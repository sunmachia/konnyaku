#!/usr/bin/env python3
"""アンケートQRのA4 4面付けシートを作る。

出力:
  survey-sheet-a4.pdf  A4・ベクター（印刷用）
  survey-sheet-a4.png  A4・300dpi（確認用）

使い方:
  python3 qr/make_survey_sheet.py
"""
from pathlib import Path

import segno
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

URL = "https://konnyaku-ss.onrender.com/survey/"
DISPLAY_URL = "konnyaku-ss.onrender.com/survey/"
FONT_PATH = "/usr/share/fonts/truetype/fonts-japanese-gothic.ttf"
FONT = "IPAGothic"

CELL_W = 105 * mm
CELL_H = 148.5 * mm
QR_SIZE = 58 * mm
BERRY = HexColor("#b23a48")
DARK = HexColor("#333333")
GRAY = HexColor("#6b6b6b")
LINE = HexColor("#dcdcdc")

OUT_DIR = Path(__file__).resolve().parent


def centered_text(c, x, y, text, size, color, bold=False):
    c.setFillColor(color)
    c.setFont(FONT, size)
    if bold:
        # 日本語の太字フォントがないため、少しずらして重ねて太く見せる
        for dx in (-0.22, 0, 0.22):
            c.drawCentredString(x + dx, y, text)
    else:
        c.drawCentredString(x, y, text)


def draw_qr(c, x, y, size):
    qr = segno.make(URL, error="h")
    matrix = qr.matrix
    border = 4
    n = len(matrix) + border * 2
    module = size / n
    c.setFillColor(HexColor("#000000"))
    for row in range(len(matrix)):
        col = 0
        while col < len(matrix):
            if not matrix[row][col]:
                col += 1
                continue
            start = col
            while col < len(matrix) and matrix[row][col]:
                col += 1
            run = col - start
            c.rect(
                x + (start + border) * module,
                y + (n - border - row - 1) * module,
                run * module,
                module,
                stroke=0,
                fill=1,
            )


def draw_card(c, ox, oy, cut=False):
    cx = ox + CELL_W / 2

    centered_text(c, cx, oy + 134 * mm, "もちもちいちごクレープ", 10, BERRY)
    c.setStrokeColor(BERRY)
    c.setLineWidth(0.5 * mm)
    c.line(cx - 12 * mm, oy + 128 * mm, cx + 12 * mm, oy + 128 * mm)

    centered_text(c, cx, oy + 112 * mm, "アンケートに", 22, DARK, bold=True)
    centered_text(c, cx, oy + 97 * mm, "ご回答お願いします", 22, BERRY, bold=True)
    centered_text(c, cx, oy + 86 * mm, "全8問・約2分", 11, GRAY)

    draw_qr(c, ox + (CELL_W - QR_SIZE) / 2, oy + 20 * mm, QR_SIZE)

    centered_text(c, cx, oy + 11 * mm, DISPLAY_URL, 7.2, GRAY)


def main():
    pdfmetrics.registerFont(TTFont(FONT, FONT_PATH))

    pdf_path = OUT_DIR / "survey-sheet-a4.pdf"
    c = canvas.Canvas(str(pdf_path), pagesize=A4)
    c.setTitle("アンケート QR 4面付け")

    for row in range(2):
        for col in range(2):
            draw_card(c, col * CELL_W, row * CELL_H)

    # 4等分の切り取り線（薄い破線）
    c.setStrokeColor(LINE)
    c.setLineWidth(0.25 * mm)
    c.setDash(3 * mm, 2 * mm)
    c.line(CELL_W, 0, CELL_W, A4[1])
    c.line(0, CELL_H, A4[0], CELL_H)
    c.setDash()

    c.showPage()
    c.save()

    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(str(pdf_path))
    page = pdf[0]
    bitmap = page.render(scale=300 / 72)
    png_path = OUT_DIR / "survey-sheet-a4.png"
    bitmap.to_pil().save(png_path, dpi=(300, 300))

    print("created:", pdf_path)
    print("created:", png_path)


if __name__ == "__main__":
    main()
