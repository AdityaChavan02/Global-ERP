import sys
import fitz  # PyMuPDF
import json
import os
import tempfile
import hashlib
import re
import io

# ── PIL for image normalization ──────────────────────────────────────────────
try:
    from PIL import Image
except ImportError:
    Image = None


def extract_headings(text):
    """Extract likely headings from page text."""
    lines = [l.strip() for l in text.split('\n') if l.strip()]
    headings = []
    for line in lines:
        if 3 < len(line) < 80:
            if line.isupper() or (line[0].isupper() and '.' not in line):
                headings.append(line)
    return headings[:5]


def extract_keywords(text):
    """Extract meaningful keywords from text, removing stopwords."""
    text = re.sub(r'[^a-zA-Z0-9\s]', ' ', text.lower())
    words = [w for w in text.split() if len(w) > 2]
    stopwords = {
        "the", "and", "for", "with", "from", "this", "that", "has", "have",
        "had", "not", "can", "will", "would", "are", "was", "were", "been",
        "its", "into", "also", "such", "which", "their", "other", "more",
    }
    words = [w for w in words if w not in stopwords]
    return list(dict.fromkeys(words))[:30]


def detect_caption(text_before, text_after):
    """Detect figure/table captions from surrounding text."""
    for text in [text_after, text_before]:
        m = re.search(
            r'(?i)(fig(ure)?|image|photo|table|diagram|chart|illustration)'
            r'[\s\d.:].*?(?=\n|$)',
            text,
        )
        if m:
            return m.group(0).strip()[:200]
    return ""


def get_text_near_bbox(page, bbox, direction="above", max_chars=300):
    """
    Extract text blocks near a bounding box on the page.

    Uses the structured text dictionary to find text blocks that are
    spatially close to the image — above or below it.
    """
    try:
        blocks = page.get_text("dict", flags=fitz.TEXT_PRESERVE_WHITESPACE)["blocks"]
    except Exception:
        return ""

    img_y0 = bbox.y0
    img_y1 = bbox.y1
    relevant = []

    for block in blocks:
        if block.get("type") != 0:  # text blocks only
            continue
        block_y0 = block.get("bbox", [0, 0, 0, 0])[1]
        block_y1 = block.get("bbox", [0, 0, 0, 0])[3]

        # Gather text from the block's lines/spans
        block_text = ""
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                block_text += span.get("text", "") + " "
        block_text = block_text.strip()
        if not block_text:
            continue

        if direction == "above" and block_y1 <= img_y0 + 5:
            relevant.append((block_y1, block_text))  # sort by closeness
        elif direction == "below" and block_y0 >= img_y1 - 5:
            relevant.append((block_y0, block_text))

    if direction == "above":
        relevant.sort(key=lambda x: -x[0])  # closest first (highest y)
    else:
        relevant.sort(key=lambda x: x[0])   # closest first (lowest y)

    result = " ".join(t for _, t in relevant[:5])
    return result[:max_chars]


def normalize_image(image_bytes, ext, width, height):
    """
    Normalize image bytes to RGB PNG using Pillow.

    Handles CMYK, palette (P), LA, and other non-standard color modes
    that Cloudinary or browsers may not render correctly.
    Returns (normalized_bytes, "png") or (original_bytes, original_ext)
    if PIL is unavailable.
    """
    if Image is None:
        return image_bytes, ext

    try:
        img = Image.open(io.BytesIO(image_bytes))
        mode = img.mode

        if mode not in ("L", "RGB", "RGBA"):
            img = img.convert("RGB")

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue(), "png"
    except Exception:
        # If PIL fails, return the raw bytes as-is
        return image_bytes, ext


def build_alt_text(caption, headings, text_before, text_after, page_num):
    """
    Build a concise descriptive alt-text from available context.
    This gives the LLM a human-readable summary of what the image depicts.
    """
    parts = []

    if caption:
        parts.append(caption)
    elif headings:
        parts.append(f"Image related to: {headings[0]}")

    # Add a snippet of surrounding context
    context_snippet = (text_before[-80:] + " " + text_after[:80]).strip()
    if context_snippet and not caption:
        parts.append(f"Context: {context_snippet}")

    parts.append(f"(Page {page_num})")

    alt = " — ".join(parts)
    return alt[:200]


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No PDF path provided"}))
        sys.exit(1)

    pdf_path = sys.argv[1]

    try:
        doc = fitz.open(pdf_path)
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)

    temp_dir = tempfile.mkdtemp(prefix="pdf_images_")
    total_pages = len(doc)

    images_metadata = []
    seen_hashes = set()

    for page_num in range(total_pages):
        page = doc[page_num]

        # Get page text
        page_text = page.get_text("text").strip()

        # Get images on this page
        image_list = page.get_images(full=True)

        for img_index, img in enumerate(image_list):
            xref = img[0]

            # Extract image bytes
            try:
                base_image = doc.extract_image(xref)
            except Exception:
                continue

            image_bytes = base_image["image"]
            ext = base_image["ext"]
            width = base_image["width"]
            height = base_image["height"]
            colorspace = base_image.get("colorspace", 3)

            # Skip tiny images (likely icons/decorations)
            if width < 50 or height < 50:
                continue

            # Deduplication via content hash
            img_hash = hashlib.md5(image_bytes).hexdigest()
            if img_hash in seen_hashes:
                continue
            seen_hashes.add(img_hash)

            # ── Normalize image to RGB PNG ───────────────────────────
            normalized_bytes, normalized_ext = normalize_image(
                image_bytes, ext, width, height
            )

            # ── Get bounding box for precise text extraction ─────────
            text_before = ""
            text_after = ""
            bbox_data = None

            try:
                rects = page.get_image_rects(xref)
                if rects and len(rects) > 0:
                    bbox = rects[0]
                    bbox_data = [
                        round(bbox.x0, 1),
                        round(bbox.y0, 1),
                        round(bbox.x1, 1),
                        round(bbox.y1, 1),
                    ]
                    text_before = get_text_near_bbox(page, bbox, "above", 300)
                    text_after = get_text_near_bbox(page, bbox, "below", 300)
            except Exception:
                pass

            # Fallback: use line-based approximation if bbox failed
            if not text_before and not text_after:
                text_lines = [l.strip() for l in page_text.split('\n') if l.strip()]
                mid = int(
                    len(text_lines) * (img_index / max(len(image_list), 1))
                )
                text_before = " ".join(text_lines[max(0, mid - 5):mid])[:300]
                text_after = " ".join(text_lines[mid:mid + 5])[:300]

            # ── Detect caption ───────────────────────────────────────
            caption = detect_caption(text_before, text_after)

            # ── Extract headings & keywords ──────────────────────────
            headings = extract_headings(page_text)
            keywords = extract_keywords(page_text)

            # ── Build alt text ───────────────────────────────────────
            alt_text = build_alt_text(
                caption, headings, text_before, text_after, page_num + 1
            )

            # ── Save normalized image to temp file ───────────────────
            temp_filename = f"image_p{page_num + 1}_{xref}.{normalized_ext}"
            temp_filepath = os.path.join(temp_dir, temp_filename)
            with open(temp_filepath, "wb") as f:
                f.write(normalized_bytes)

            images_metadata.append({
                "tempFilePath": temp_filepath,
                "pageNumber": page_num + 1,
                "width": width,
                "height": height,
                "format": normalized_ext,
                "colorSpace": str(colorspace),
                "objectNumber": xref,
                "sizeBytes": len(normalized_bytes),
                "imageHash": img_hash,
                "pageText": page_text[:500],
                "textBefore": text_before,
                "textAfter": text_after,
                "captionText": caption,
                "nearbyHeadings": headings,
                "contextKeywords": keywords,
                "altText": alt_text,
                "bbox": bbox_data,
            })

    doc.close()

    # Return JSON to stdout
    print(json.dumps({
        "success": True,
        "tempDir": temp_dir,
        "totalPages": total_pages,
        "images": images_metadata,
    }))


if __name__ == "__main__":
    main()
