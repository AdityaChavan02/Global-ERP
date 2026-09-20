import sys
import os
import json
import io
import hashlib

try:
    from PIL import Image
except ImportError:
    Image = None

def normalize_image(image_bytes, ext):
    if Image is None:
        return image_bytes, ext
    try:
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode not in ("L", "RGB", "RGBA"):
            img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue(), "png"
    except Exception:
        return image_bytes, ext

def extract_docx(file_path):
    output = {"pages": [], "images": [], "tables": []}
    try:
        import docx
        doc = docx.Document(file_path)
        full_text = []
        for p in doc.paragraphs:
            if p.text.strip():
                full_text.append(p.text.strip())

        output["pages"].append({
            "pageNumber": 1,
            "text": "\n\n".join(full_text)
        })

        for i, table in enumerate(doc.tables):
            table_data = []
            for row in table.rows:
                row_cells = [cell.text.strip() for cell in row.cells]
                table_data.append(row_cells)
            if table_data:
                headers = table_data[0]
                rows = table_data[1:]
                md_lines = ["| " + " | ".join(headers) + " |", "| " + " | ".join(["---"] * len(headers)) + " |"]
                for r in rows:
                    md_lines.append("| " + " | ".join(r) + " |")
                output["tables"].append({
                    "pageNumber": 1,
                    "tableNumber": i + 1,
                    "markdown": "\n".join(md_lines)
                })
    except Exception as e:
        output["pages"].append({
            "pageNumber": 1,
            "text": f"Error parsing Word file: {str(e)}"
        })
    print(json.dumps(output))

def extract_excel(file_path):
    """Extract text and tables from .xls and .xlsx files."""
    output = {"pages": [], "images": [], "tables": []}
    ext = os.path.splitext(file_path)[1].lower()
    try:
        if ext == '.xlsx':
            import openpyxl
            wb = openpyxl.load_workbook(file_path, data_only=True)
            sheet_names = wb.sheetnames
            for sheet_idx, sheet_name in enumerate(sheet_names):
                ws = wb[sheet_name]
                rows_data = []
                text_lines = []
                for row in ws.iter_rows(values_only=True):
                    row_vals = [str(cell) if cell is not None else "" for cell in row]
                    if any(v.strip() for v in row_vals):
                        rows_data.append(row_vals)
                        text_lines.append("  ".join(v for v in row_vals if v.strip()))

                page_text = f"[Sheet: {sheet_name}]\n" + "\n".join(text_lines)
                output["pages"].append({
                    "pageNumber": sheet_idx + 1,
                    "text": page_text
                })

                # Build markdown table for this sheet
                if len(rows_data) >= 2:
                    headers = rows_data[0]
                    md_lines = [
                        "| " + " | ".join(headers) + " |",
                        "| " + " | ".join(["---"] * len(headers)) + " |"
                    ]
                    for r in rows_data[1:]:
                        md_lines.append("| " + " | ".join(r) + " |")
                    output["tables"].append({
                        "pageNumber": sheet_idx + 1,
                        "tableNumber": sheet_idx + 1,
                        "markdown": "\n".join(md_lines)
                    })
                elif rows_data:
                    output["tables"].append({
                        "pageNumber": sheet_idx + 1,
                        "tableNumber": sheet_idx + 1,
                        "markdown": "\n".join("| " + " | ".join(r) + " |" for r in rows_data)
                    })

        elif ext == '.xls':
            import xlrd
            wb = xlrd.open_workbook(file_path)
            for sheet_idx in range(wb.nsheets):
                ws = wb.sheet_by_index(sheet_idx)
                sheet_name = ws.name
                rows_data = []
                text_lines = []
                for row_idx in range(ws.nrows):
                    row_vals = [str(ws.cell_value(row_idx, col)) for col in range(ws.ncols)]
                    if any(v.strip() for v in row_vals):
                        rows_data.append(row_vals)
                        text_lines.append("  ".join(v for v in row_vals if v.strip()))

                page_text = f"[Sheet: {sheet_name}]\n" + "\n".join(text_lines)
                output["pages"].append({
                    "pageNumber": sheet_idx + 1,
                    "text": page_text
                })

                if len(rows_data) >= 2:
                    headers = rows_data[0]
                    md_lines = [
                        "| " + " | ".join(headers) + " |",
                        "| " + " | ".join(["---"] * len(headers)) + " |"
                    ]
                    for r in rows_data[1:]:
                        md_lines.append("| " + " | ".join(r) + " |")
                    output["tables"].append({
                        "pageNumber": sheet_idx + 1,
                        "tableNumber": sheet_idx + 1,
                        "markdown": "\n".join(md_lines)
                    })

    except Exception as e:
        output["pages"].append({
            "pageNumber": 1,
            "text": f"Error parsing Excel file: {str(e)}"
        })
    print(json.dumps(output))

def extract_text_file(file_path):
    """Extract plain text files."""
    output = {"pages": [], "images": [], "tables": []}
    try:
        with open(file_path, 'r', encoding='utf-8', errors='replace') as f:
            content = f.read()
        output["pages"].append({"pageNumber": 1, "text": content})
    except Exception as e:
        output["pages"].append({"pageNumber": 1, "text": f"Error reading text file: {str(e)}"})
    print(json.dumps(output))

def extract_pdf(pdf_path):
    import fitz  # PyMuPDF
    doc = fitz.open(pdf_path)
    output = {
        "pages": [],
        "images": [],
        "tables": []
    }

    temp_dir = os.path.dirname(pdf_path)
    seen_hashes = set()
    
    plumber_pdf = None
    try:
        import pdfplumber
        plumber_pdf = pdfplumber.open(pdf_path)
    except:
        pass

    for page_num in range(len(doc)):
        page = doc[page_num]
        try:
            if plumber_pdf:
                plumber_page = plumber_pdf.pages[page_num]
                layout_text = plumber_page.extract_text(layout=True)
                if layout_text:
                    output["pages"].append({
                        "pageNumber": page_num + 1,
                        "text": layout_text
                    })
                else:
                    output["pages"].append({
                        "pageNumber": page_num + 1,
                        "text": page.get_text("text")
                    })
            else:
                output["pages"].append({
                    "pageNumber": page_num + 1,
                    "text": page.get_text("text")
                })
        except Exception as e:
            output["pages"].append({
                "pageNumber": page_num + 1,
                "text": page.get_text("text")
            })

        try:
            tabs = page.find_tables()
            for tab in tabs.tables:
                df = tab.to_pandas()
                md = df.to_markdown(index=False) if not df.empty else ""
                if md:
                    output["tables"].append({
                        "pageNumber": page_num + 1,
                        "tableNumber": len(output["tables"]) + 1,
                        "markdown": md
                    })
        except Exception as e:
            pass

        for img_index, img in enumerate(page.get_images(full=True)):
            xref = img[0]
            try:
                base_image = doc.extract_image(xref)
                image_bytes = base_image["image"]
                ext = base_image["ext"]
                width = base_image["width"]
                height = base_image["height"]
                
                if width < 100 or height < 100:
                    continue
                
                img_hash = hashlib.md5(image_bytes).hexdigest()
                if img_hash in seen_hashes:
                    continue
                seen_hashes.add(img_hash)

                norm_bytes, norm_ext = normalize_image(image_bytes, ext)
                img_path = os.path.join(temp_dir, f"img_p{page_num + 1}_{xref}.{norm_ext}")
                
                with open(img_path, "wb") as f:
                    f.write(norm_bytes)
                
                output["images"].append({
                    "pageNumber": page_num + 1,
                    "imagePath": img_path
                })
            except:
                continue

    doc.close()
    if plumber_pdf:
        plumber_pdf.close()
    print(json.dumps(output))

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No file provided"}))
        sys.exit(1)
    
    file_path = sys.argv[1]
    ext = os.path.splitext(file_path)[1].lower()
    
    if ext in ['.doc', '.docx']:
        extract_docx(file_path)
    elif ext in ['.xls', '.xlsx']:
        extract_excel(file_path)
    elif ext in ['.txt', '.csv', '.md']:
        extract_text_file(file_path)
    else:
        # Default: treat as PDF
        extract_pdf(file_path)
