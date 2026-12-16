"""Place a sample quotation on a supplied A4 letterhead."""

from io import BytesIO
from pathlib import Path
import sys

from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


def naira(value: int) -> str:
    return f"₦{value:,.2f}"


def main(letterhead: Path, output: Path) -> None:
    pdfmetrics.registerFont(TTFont("Arial", "C:/Windows/Fonts/arial.ttf"))
    pdfmetrics.registerFont(TTFont("Arial-Bold", "C:/Windows/Fonts/arialbd.ttf"))
    rows = [
        ("4 in PVC pipe", 14, 8000),
        ("4 in PVC bend", 20, 1200),
        ("4 x 2 in PVC wye", 7, 2500),
        ("2 in PVC pipe", 7, 4000),
        ("2 in PVC bend", 20, 700),
        ("½ in pressure pipe", 3, 4000),
        ("½ in pressure elbow", 25, 100),
        ("Thread tape", 2, 600),
        ("Water closet", 5, 70000),
        ("Pan connector", 5, 5000),
    ]
    subtotal = sum(quantity * price for _, quantity, price in rows)
    service_charge = 30000

    stream = BytesIO()
    pdf = canvas.Canvas(stream, pagesize=A4)
    navy = HexColor("#123354")
    teal = HexColor("#0E8FA1")
    muted = HexColor("#60758A")
    border = HexColor("#D7E2EA")
    light = HexColor("#F0F7FA")

    pdf.setFillColor(navy)
    pdf.setFont("Arial-Bold", 17)
    pdf.drawString(50, 690, "QUOTATION")
    pdf.setFont("Arial", 9)
    pdf.setFillColor(muted)
    pdf.drawRightString(545, 693, "16 December 2026")
    pdf.drawString(50, 670, "Prepared for: Sample Customer")
    pdf.drawString(50, 655, "Project: Plumbing materials and installation")

    table_left, table_right = 50, 545
    top = 628
    header_height = 34
    row_height = 31
    pdf.setFillColor(light)
    pdf.rect(table_left, top - header_height, table_right - table_left, header_height, fill=1, stroke=0)
    pdf.setFillColor(navy)
    pdf.setFont("Arial-Bold", 9)
    pdf.drawCentredString(69, top - 22, "S/N")
    pdf.drawString(89, top - 22, "DESCRIPTION")
    pdf.drawCentredString(360, top - 22, "QTY")
    pdf.drawCentredString(433, top - 22, "UNIT PRICE")
    pdf.drawCentredString(510, top - 22, "AMOUNT")
    pdf.setStrokeColor(border)
    pdf.line(table_left, top - header_height, table_right, top - header_height)

    y = top - header_height
    for number, (description, quantity, unit_price) in enumerate(rows, 1):
        if number % 2 == 0:
            pdf.setFillColor(HexColor("#FBFCFD"))
            pdf.rect(table_left, y - row_height, table_right - table_left, row_height, fill=1, stroke=0)
        pdf.setFillColor(navy)
        pdf.setFont("Arial", 9)
        pdf.drawCentredString(69, y - 20, str(number))
        pdf.drawString(89, y - 20, description)
        pdf.drawCentredString(360, y - 20, str(quantity))
        pdf.drawCentredString(433, y - 20, naira(unit_price))
        pdf.drawCentredString(510, y - 20, naira(quantity * unit_price))
        y -= row_height
        pdf.setStrokeColor(border)
        pdf.line(table_left, y, table_right, y)

    y -= 18
    pdf.setFillColor(muted)
    pdf.setFont("Arial", 10)
    pdf.drawRightString(435, y, "Materials subtotal")
    pdf.drawRightString(545, y, naira(subtotal))
    y -= 22
    pdf.drawRightString(435, y, "Service charge")
    pdf.drawRightString(545, y, naira(service_charge))
    y -= 15
    pdf.setStrokeColor(teal)
    pdf.line(330, y, table_right, y)
    y -= 23
    pdf.setFillColor(navy)
    pdf.setFont("Arial-Bold", 12)
    pdf.drawRightString(435, y, "GRAND TOTAL")
    pdf.drawRightString(545, y, naira(subtotal + service_charge))
    pdf.save()

    stream.seek(0)
    overlay = PdfReader(stream)
    writer = PdfWriter(clone_from=str(letterhead))
    writer.pages[0].merge_page(overlay.pages[0])
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as target:
        writer.write(target)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
