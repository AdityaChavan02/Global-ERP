"""
Generate Employee Master Import Template
=========================================
Run this script once to produce Employee_Master_Template.xlsx.
Fill in your employee data and hand it back to the AI to import.

Requirements:
    pip install openpyxl

Usage:
    python scripts/generate_employee_template.py
    # → produces Employee_Master_Template.xlsx in the project root
"""

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import os

OUTPUT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "Employee_Master_Template.xlsx"
)

# ── Column definitions ────────────────────────────────────────────────────────
# Each entry: (Header label, Example / allowed values, Required?)
COLUMNS = [
    # ── Core identity ─────────────────────────────────────────────────────────
    ("EMPNO",                   "e.g. SKG-001 (leave blank to auto-generate)",       False),
    ("Full Name",               "Ramesh Kumar Sharma",                               True),
    ("Designation",             "e.g. HR Executive / Site Engineer",                 True),
    ("Department",              "e.g. HR / Finance / Procurement / PMG",             True),
    ("Employment Type",         "PERMANENT / PROBATION / INTERN / CONTRACT",         True),
    ("Work Mode",               "OFFICE / ONSITE / REMOTE",                          True),
    ("Date of Joining",         "DD-MMM-YY  e.g. 01-Apr-26",                        True),
    ("Date of Birth",           "DD-MM-YYYY  e.g. 15-06-1990",                      True),
    ("Gender",                  "MALE / FEMALE / OTHER",                             True),
    ("Nationality",             "Indian",                                            False),
    ("Marital Status",          "Single / Married / Divorced / Widowed",             False),
    ("Blood Group",             "A+ / B+ / O+ / AB+ / A- / B- / O- / AB-",          False),
    ("Grade",                   "e.g. G1 / G2 / G3",                                False),

    # ── Probation ─────────────────────────────────────────────────────────────
    ("Probation End Date",      "DD-MM-YYYY  (blank if PERMANENT/INTERN)",           False),

    # ── Reporting ─────────────────────────────────────────────────────────────
    ("Reporting Manager Name",  "Full name of direct manager",                       False),
    ("Reporting Manager EMPNO", "Manager's EMPNO (e.g. SKG-001)",                   False),

    # ── Contact ───────────────────────────────────────────────────────────────
    ("Present Mobile",          "10-digit mobile number",                            True),
    ("Present Email",           "personal or work email",                            False),
    ("Present Address",         "Full present address",                              False),
    ("Present Telephone",       "Landline (optional)",                               False),
    ("Permanent Mobile",        "If different from present",                         False),
    ("Permanent Email",         "If different from present",                         False),
    ("Permanent Address",       "Full permanent address",                            False),
    ("Permanent Telephone",     "Landline (optional)",                               False),

    # ── Emergency contact ─────────────────────────────────────────────────────
    ("Emergency Contact Person","Name of emergency contact",                         False),
    ("Emergency Mobile",        "10-digit mobile",                                   False),
    ("Emergency Address",       "Address of emergency contact",                      False),

    # ── Statutory IDs ─────────────────────────────────────────────────────────
    ("PAN No",                  "ABCDE1234F",                                        True),
    ("Aadhaar No",              "12-digit Aadhaar number",                           True),
    ("UAN Number",              "Universal Account Number (EPFO)",                   False),

    # ── Bank details ──────────────────────────────────────────────────────────
    ("Bank Name",               "e.g. State Bank of India",                         True),
    ("Bank Account Number",     "Account number (no spaces)",                        True),
    ("Bank IFSC Code",          "e.g. SBIN0001234",                                 True),

    # ── Passport (optional) ───────────────────────────────────────────────────
    ("Passport No",             "e.g. A1234567",                                     False),
    ("Passport Issue Date",     "DD-MM-YYYY",                                        False),
    ("Passport Expiry",         "DD-MM-YYYY",                                        False),
    ("Passport Issued At",      "City/Country of issue",                             False),

    # ── Driving licence (optional) ────────────────────────────────────────────
    ("Driving Licence No",      "",                                                  False),
    ("Licence Issue Date",      "DD-MM-YYYY",                                        False),
    ("Licence Expiry",          "DD-MM-YYYY",                                        False),
    ("Licence Issued At",       "RTO name / city",                                   False),

    # ── Miscellaneous ─────────────────────────────────────────────────────────
    ("Hobbies",                 "free text",                                         False),
    ("Computer Proficiency",    "MS Office / Tally / AutoCAD etc.",                  False),
    ("Wedding Anniversary",     "DD-MM-YYYY  (if applicable)",                       False),
    ("CTC Per Annum",           "e.g. 3,60,000",                                     False),

    # ── Education (simplified — fill one row per employee for highest degree) ─
    ("Highest Qualification",   "e.g. B.E. / B.Sc / MBA",                           False),
    ("University / Board",      "University / Board name",                           False),
    ("Year of Passing",         "YYYY",                                              False),
    ("Percentage / CGPA",       "e.g. 72% or 7.8 CGPA",                             False),

    # ── Previous employment (last employer) ───────────────────────────────────
    ("Previous Employer",       "Company name",                                      False),
    ("Previous Designation",    "Role held",                                         False),
    ("Previous From Date",      "DD-MM-YYYY",                                        False),
    ("Previous To Date",        "DD-MM-YYYY",                                        False),
    ("Previous CTC",            "Annual CTC at last employer",                       False),
    ("Reason for Leaving",      "free text",                                         False),
]

# ── Styles ────────────────────────────────────────────────────────────────────
HEADER_FILL   = PatternFill("solid", fgColor="1F4E79")   # deep navy
REQUIRED_FILL = PatternFill("solid", fgColor="C6EFCE")   # light green
EXAMPLE_FILL  = PatternFill("solid", fgColor="FFF2CC")   # light yellow
HEADER_FONT   = Font(color="FFFFFF", bold=True, size=10)
LABEL_FONT    = Font(bold=True, size=9)
DATA_FONT     = Font(size=9)
CENTER        = Alignment(horizontal="center", vertical="center", wrap_text=True)
LEFT          = Alignment(horizontal="left",   vertical="center", wrap_text=True)

THIN = Side(border_style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def build_workbook() -> openpyxl.Workbook:
    wb = openpyxl.Workbook()

    # ── Instructions sheet ────────────────────────────────────────────────────
    ins = wb.active
    ins.title = "Instructions"
    ins.column_dimensions["A"].width = 100

    instructions = [
        ("Global-ERP — Employee Master Import Template", True),
        ("", False),
        ("HOW TO USE", True),
        ("1. Switch to the 'Employee Master' sheet.", False),
        ("2. Row 1 = column headers (do not edit).", False),
        ("3. Row 2 = example values / allowed options — delete this row before handing back.", False),
        ("4. Green headers = REQUIRED fields.  White headers = optional.", False),
        ("5. Fill one employee per row starting at row 3.", False),
        ("6. Date format: DD-MMM-YY  (e.g. 01-Apr-26) for Date of Joining; DD-MM-YYYY for DOB.", False),
        ("7. Leave EMPNO blank — the system will auto-generate it from your org prefix.", False),
        ("8. Employment Type options:  PERMANENT | PROBATION | INTERN | CONTRACT", False),
        ("9. Work Mode options:        OFFICE | ONSITE | REMOTE", False),
        ("10. Do NOT merge cells or add extra sheets — the import script reads this sheet only.", False),
        ("", False),
        ("SENSITIVE DATA WARNING", True),
        ("This file contains Aadhaar, PAN and bank details.", False),
        ("Store it encrypted and share only over secure channels.", False),
        ("Delete the file once the import is confirmed successful.", False),
    ]

    for row_idx, (text, bold) in enumerate(instructions, start=1):
        cell = ins.cell(row=row_idx, column=1, value=text)
        cell.font = Font(bold=bold, size=11 if bold else 10,
                         color="1F4E79" if bold else "000000")
        cell.alignment = LEFT

    # ── Employee Master sheet ─────────────────────────────────────────────────
    ws = wb.create_sheet("Employee Master")

    # Header row
    for col_idx, (label, example, required) in enumerate(COLUMNS, start=1):
        cell = ws.cell(row=1, column=col_idx, value=label)
        cell.font = HEADER_FONT
        cell.fill = PatternFill("solid", fgColor="1F4E79") if not required else PatternFill("solid", fgColor="2E75B6")
        # Mark required columns with a bright accent
        if required:
            cell.fill = PatternFill("solid", fgColor="C00000")  # red = required
        cell.alignment = CENTER
        cell.border = BORDER

    # Example row (row 2)
    for col_idx, (label, example, required) in enumerate(COLUMNS, start=1):
        cell = ws.cell(row=2, column=col_idx, value=example)
        cell.font  = Font(italic=True, size=8, color="595959")
        cell.fill  = EXAMPLE_FILL
        cell.alignment = LEFT
        cell.border = BORDER

    # Data rows (3 blank rows as guides)
    for row_idx in range(3, 8):
        for col_idx in range(1, len(COLUMNS) + 1):
            cell = ws.cell(row=row_idx, column=col_idx, value="")
            cell.border = BORDER
            cell.alignment = LEFT
            cell.font = DATA_FONT

    # Column widths
    NARROW = 15
    MEDIUM = 22
    WIDE   = 32
    WIDTH_MAP = {
        "Full Name": WIDE, "Present Address": WIDE, "Permanent Address": WIDE,
        "Emergency Address": WIDE, "Present Email": MEDIUM, "Permanent Email": MEDIUM,
        "EMPNO": 14, "Designation": MEDIUM, "Department": MEDIUM,
        "Reporting Manager Name": MEDIUM, "Bank Name": MEDIUM,
        "Bank Account Number": 20, "Bank IFSC Code": 16,
        "Previous Employer": WIDE, "Highest Qualification": MEDIUM,
    }

    for col_idx, (label, _, _) in enumerate(COLUMNS, start=1):
        col_letter = get_column_letter(col_idx)
        ws.column_dimensions[col_letter].width = WIDTH_MAP.get(label, NARROW)

    # Freeze header rows
    ws.freeze_panes = "A3"

    # Legend at the bottom
    legend_row = 10
    ws.cell(row=legend_row, column=1, value="LEGEND:").font = Font(bold=True, size=9)
    req_cell = ws.cell(row=legend_row, column=2, value="Red header = Required field")
    req_cell.fill = PatternFill("solid", fgColor="C00000")
    req_cell.font = Font(color="FFFFFF", size=9)
    opt_cell = ws.cell(row=legend_row, column=3, value="Blue header = Optional field")
    opt_cell.fill = PatternFill("solid", fgColor="1F4E79")
    opt_cell.font = Font(color="FFFFFF", size=9)
    ex_cell = ws.cell(row=legend_row, column=4, value="Yellow row = Example / delete before import")
    ex_cell.fill = EXAMPLE_FILL
    ex_cell.font = Font(size=9)

    return wb


def main():
    wb = build_workbook()
    wb.save(OUTPUT_PATH)
    print(f"Template written to: {OUTPUT_PATH}")
    print(f"Columns: {len(COLUMNS)}")
    print("Fill it in, then hand it back to the AI for import.")


if __name__ == "__main__":
    main()
