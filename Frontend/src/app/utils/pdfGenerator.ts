import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

/**
 * Helper to convert form input elements to static text inside the iframe document.
 * This is necessary because browsers optimize rendering by skipping the drawing
 * of text inside inputs/textareas when the iframe is hidden or offscreen.
 */
const convertInputsToStaticText = (doc: Document) => {
    const win = doc.defaultView || window;

    // 1. Convert Text/Date/Email inputs
    const inputs = Array.from(doc.querySelectorAll('input:not([type="checkbox"]):not([type="radio"])'));
    for (const input of inputs) {
        const htmlInput = input as HTMLInputElement;
        const val = htmlInput.value || htmlInput.getAttribute('value') || '';
        
        const textSpan = doc.createElement('span');
        textSpan.textContent = val;
        
        // Copy computed styles to match layout perfectly
        const computedStyle = win.getComputedStyle(htmlInput);
        textSpan.style.fontFamily = computedStyle.fontFamily || 'Arial, sans-serif';
        textSpan.style.fontSize = computedStyle.fontSize || '11px';
        textSpan.style.fontWeight = computedStyle.fontWeight || 'normal';
        textSpan.style.color = '#000000';
        textSpan.style.display = 'inline-block';
        textSpan.style.width = '100%';
        textSpan.style.padding = computedStyle.padding || '2px 0';
        textSpan.style.margin = computedStyle.margin || '0';
        textSpan.style.lineHeight = computedStyle.lineHeight || 'normal';
        textSpan.style.verticalAlign = 'middle';
        
        htmlInput.parentNode?.replaceChild(textSpan, htmlInput);
    }
    
    // 2. Convert Textareas
    const textareas = Array.from(doc.querySelectorAll('textarea'));
    for (const textarea of textareas) {
        const val = textarea.value || textarea.textContent || '';
        
        const textDiv = doc.createElement('div');
        textDiv.textContent = val;
        textDiv.style.whiteSpace = 'pre-wrap';
        
        const computedStyle = win.getComputedStyle(textarea);
        textDiv.style.fontFamily = computedStyle.fontFamily || 'Arial, sans-serif';
        textDiv.style.fontSize = computedStyle.fontSize || '11px';
        textDiv.style.color = '#000000';
        textDiv.style.width = '100%';
        textDiv.style.padding = computedStyle.padding || '2px 0';
        textDiv.style.margin = computedStyle.margin || '0';
        textDiv.style.lineHeight = computedStyle.lineHeight || 'normal';
        
        textarea.parentNode?.replaceChild(textDiv, textarea);
    }
    
    // 3. Convert Selects
    const selects = Array.from(doc.querySelectorAll('select'));
    for (const select of selects) {
        const val = select.options[select.selectedIndex]?.text || select.value || '';
        
        const textSpan = doc.createElement('span');
        textSpan.textContent = val;
        
        const computedStyle = win.getComputedStyle(select);
        textSpan.style.fontFamily = computedStyle.fontFamily || 'Arial, sans-serif';
        textSpan.style.fontSize = computedStyle.fontSize || '11px';
        textSpan.style.color = '#000000';
        textSpan.style.display = 'inline-block';
        textSpan.style.width = '100%';
        
        select.parentNode?.replaceChild(textSpan, select);
    }
    
    // 4. Convert Checkboxes
    const checkboxes = Array.from(doc.querySelectorAll('input[type="checkbox"]'));
    for (const checkbox of checkboxes) {
        const htmlCheckbox = checkbox as HTMLInputElement;
        const isChecked = htmlCheckbox.checked || htmlCheckbox.hasAttribute('checked');
        
        const textSpan = doc.createElement('span');
        // Use standard Unicode checkmark boxes for clean professional rendering
        textSpan.textContent = isChecked ? '☑' : '☐';
        textSpan.style.fontSize = '14px';
        textSpan.style.fontWeight = 'bold';
        textSpan.style.color = '#000000';
        textSpan.style.display = 'inline-flex';
        textSpan.style.alignItems = 'center';
        textSpan.style.justifyContent = 'center';
        textSpan.style.verticalAlign = 'middle';
        textSpan.style.marginRight = '4px';
        
        checkbox.parentNode?.replaceChild(textSpan, checkbox);
    }

    // 5. Convert Radio Buttons
    const radios = Array.from(doc.querySelectorAll('input[type="radio"]'));
    for (const radio of radios) {
        const htmlRadio = radio as HTMLInputElement;
        const isChecked = htmlRadio.checked || htmlRadio.hasAttribute('checked');
        
        const textSpan = doc.createElement('span');
        textSpan.textContent = isChecked ? '◉' : '◯';
        textSpan.style.fontSize = '12px';
        textSpan.style.fontWeight = 'bold';
        textSpan.style.color = '#000000';
        textSpan.style.display = 'inline-flex';
        textSpan.style.alignItems = 'center';
        textSpan.style.justifyContent = 'center';
        textSpan.style.verticalAlign = 'middle';
        textSpan.style.marginRight = '4px';
        
        radio.parentNode?.replaceChild(textSpan, radio);
    }
};

/**
 * generatePdfFromHtml (Client-side)
 *
 * Generates a pixel-perfect, high-resolution PDF from an HTML string completely
 * in the background using a hidden iframe, html2canvas (at 2x scale), and jsPDF.
 *
 * - No windows/tabs are opened.
 * - Captures the beautiful screen layout directly (rather than print layout) to avoid
 *   distortion, baseline shifting, and font overlaps.
 * - Slices long pages or fits them precisely to A4 pages to prevent layout distortion/cutoff.
 */
export const generatePdfFromHtml = async (htmlContent: string, filename: string): Promise<File> => {
    // 1. Create a hidden iframe to render the HTML off-screen
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '-9999px';
    iframe.style.width = '850px'; // Wide enough for screens (A4 standard width in layout)
    iframe.style.height = '1200px'; // Height matching standard layout ratio
    iframe.style.border = 'none';
    
    // CRITICAL: Use opacity: 0 and pointer-events: none instead of visibility: hidden.
    // This tells the browser layout engine to fully compute and render font baselines,
    // metrics, and kerning, avoiding shifted text/overlapping bugs inside the iframe.
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    
    document.body.appendChild(iframe);
    
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
        document.body.removeChild(iframe);
        throw new Error('We couldn\'t create pDF generation iframe just now. Please try again.');
    }
    
    // Write HTML content into the iframe
    iframeDoc.open();
    iframeDoc.write(htmlContent);
    iframeDoc.close();
    
    // 2. Wait for iframe resources (images, fonts) to load
    await new Promise<void>((resolve) => {
        let loaded = false;
        const onIframeLoad = () => {
            if (loaded) return;
            loaded = true;
            resolve();
        };
        
        iframe.onload = onIframeLoad;
        // Fallback safety timeout
        setTimeout(onIframeLoad, 250);
    });

    // Wait for all images inside the iframe to finish loading
    const images = Array.from(iframeDoc.getElementsByTagName('img'));
    await Promise.all(
        images.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise<void>((resolveImage) => {
                img.onload = () => resolveImage();
                img.onerror = () => resolveImage(); // resolve even on error to avoid hanging
            });
        })
    );

    // Wait for fonts to load in the iframe context
    if (iframe.contentWindow && 'fonts' in iframe.contentWindow.document) {
        try {
            await (iframe.contentWindow.document as any).fonts.ready;
        } catch (err) {
            console.warn('Font loading check failed:', err);
        }
    }

    // Convert inputs to static text while styles are active
    convertInputsToStaticText(iframeDoc);

    // 3. Inject CSS overrides to clean up borders, margins and vertical alignment bugs in html2canvas
    try {
        const styleOverride = iframeDoc.createElement('style');
        styleOverride.innerHTML = `
            /* Remove outer webpage borders and box-shadows for a native PDF feel */
            .page, .esic-page, .nomination-page, .payslip-page {
                border: none !important;
                box-shadow: none !important;
                margin: 0 auto !important;
                background: #ffffff !important;
            }
            
            /* Reset body margins and background */
            body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
            }
            
            /* Clean table cell padding, line-height, and middle alignment to buffer any baseline drift */
            td, th {
                vertical-align: middle !important;
                line-height: 1.4 !important;
                padding: 6px 8px !important;
            }
        `;
        iframeDoc.head.appendChild(styleOverride);
    } catch (cssErr) {
        console.warn('Could not inject override styles:', cssErr);
    }

    // Give the layout engine a split second to re-calculate layout after styling updates
    await new Promise((resolve) => setTimeout(resolve, 100));

    // 4. Locate page elements or fall back to body
    const pageElements = Array.from(iframeDoc.querySelectorAll('.page, .esic-page, .nomination-page, .payslip-page'));
    
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = 210; // mm
    const pdfHeight = 297; // mm
    
    try {
        if (pageElements.length > 0) {
            // Process page-by-page to ensure perfectly clean breaks without splitting rows/text
            for (let i = 0; i < pageElements.length; i++) {
                if (i > 0) {
                    pdf.addPage();
                }
                const element = pageElements[i] as HTMLElement;
                
                const canvas = await html2canvas(element, {
                    scale: 2.0, // Use integer scale (2) to avoid sub-pixel layout rendering offsets
                    useCORS: true,
                    logging: false,
                    backgroundColor: '#ffffff',
                    allowTaint: true,
                    scrollX: 0,
                    scrollY: 0,
                    windowWidth: element.offsetWidth || 820,
                });
                
                const imgData = canvas.toDataURL('image/jpeg', 0.95);
                
                // Add the page image, stretching it to exactly fit A4 page coordinates
                pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
            }
        } else {
            // Fallback: If no page elements found, capture the entire body and slice it
            const bodyElement = iframeDoc.body;
            
            const canvas = await html2canvas(bodyElement, {
                scale: 2.0, // Use integer scale (2)
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
                allowTaint: true,
                scrollX: 0,
                scrollY: 0,
                windowWidth: 820,
            });
            
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            
            // Slicing math in pixels (A4 ratio is 297 / 210 = 1.4142)
            const pxPageHeight = canvasWidth * 1.4142;
            const numPages = Math.ceil(canvasHeight / pxPageHeight);
            
            for (let pageNum = 0; pageNum < numPages; pageNum++) {
                if (pageNum > 0) {
                    pdf.addPage();
                }
                
                const yStart = pageNum * pxPageHeight;
                const hSlice = Math.min(pxPageHeight, canvasHeight - yStart);
                
                // Programmatic canvas slicing for bulletproof page splitting
                const sliceCanvas = document.createElement('canvas');
                sliceCanvas.width = canvasWidth;
                sliceCanvas.height = hSlice;
                
                const ctx = sliceCanvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(
                        canvas,
                        0, yStart, canvasWidth, hSlice, // Source coordinates
                        0, 0, canvasWidth, hSlice       // Destination coordinates
                    );
                }
                
                const imgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
                const slideRatio = hSlice / canvasWidth;
                const slidePdfHeight = pdfWidth * slideRatio;
                
                pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, slidePdfHeight, undefined, 'FAST');
            }
        }
    } finally {
        // Clean up the iframe from DOM
        if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
        }
    }

    const pdfBlob = pdf.output('blob');
    return new File([pdfBlob], filename, { type: 'application/pdf' });
};
