import io
import math
import re
from typing import Any, Dict, List

from docx import Document
from docx.shared import Inches as DocxInches, Pt as DocxPt, RGBColor as DocxRGB
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

from app.services.slide_visuals import (
    generate_slide_illustration_bytes,
    get_content_background_bytes,
    get_cover_background_bytes,
    hex_to_rgb,
)

_XML_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")

THEMES: Dict[str, Dict[str, RGBColor]] = {
    "google_blue": {
        "primary": RGBColor(11, 87, 208),
        "primary_soft": RGBColor(232, 240, 254),
        "dark": RGBColor(31, 31, 31),
        "muted": RGBColor(95, 99, 104),
        "bg": RGBColor(255, 255, 255),
        "card_bg": RGBColor(248, 250, 253),
        "border": RGBColor(224, 226, 224),
        "accent": RGBColor(194, 231, 255),
    },
    "slate_executive": {
        "primary": RGBColor(30, 41, 59),
        "primary_soft": RGBColor(241, 245, 249),
        "dark": RGBColor(15, 23, 42),
        "muted": RGBColor(100, 116, 139),
        "bg": RGBColor(255, 255, 255),
        "card_bg": RGBColor(248, 250, 252),
        "border": RGBColor(226, 232, 240),
        "accent": RGBColor(203, 213, 225),
    },
    "emerald_corporate": {
        "primary": RGBColor(5, 122, 85),
        "primary_soft": RGBColor(236, 253, 245),
        "dark": RGBColor(17, 24, 39),
        "muted": RGBColor(75, 85, 99),
        "bg": RGBColor(255, 255, 255),
        "card_bg": RGBColor(249, 250, 251),
        "border": RGBColor(229, 231, 235),
        "accent": RGBColor(209, 250, 229),
    },
}


def _clean_text(val: Any, fallback: str = "") -> str:
    if val is None:
        return fallback
    s = _XML_CTRL_RE.sub("", str(val)).strip()
    return s if s else fallback


def _safe_float(val: Any) -> float:
    if val is None or isinstance(val, bool):
        return 0.0
    if isinstance(val, (int, float)):
        return float(val) if math.isfinite(val) else 0.0
    s = _clean_text(val).replace(",", "").replace("%", "").replace(" ", "")
    try:
        f = float(s)
        return f if math.isfinite(f) else 0.0
    except Exception:
        return 0.0


def _get_theme(theme_key: str) -> Dict[str, RGBColor]:
    return THEMES.get(theme_key, THEMES["google_blue"])


def _apply_bg_image(slide, img_bytes: bytes, prs: Presentation) -> None:
    slide.shapes.add_picture(io.BytesIO(img_bytes), Inches(0), Inches(0), prs.slide_width, prs.slide_height)


def _add_footer(
    slide,
    deck_title: str,
    page_num: int,
    total_pages: int,
    t: Dict[str, RGBColor],
    dark_mode: bool = False,
) -> None:
    line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.6), Inches(6.95), Inches(12.13), Inches(0.015))
    line.fill.solid()
    line.fill.fore_color.rgb = RGBColor(255, 255, 255) if dark_mode else t["border"]
    line.line.fill.background()

    text_col = RGBColor(226, 232, 240) if dark_mode else t["muted"]

    tb = slide.shapes.add_textbox(Inches(0.6), Inches(7.02), Inches(9.5), Inches(0.35))
    tf = tb.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = f"{_clean_text(deck_title)[:80]}  •  Enterprise AI Knowledge Hub"
    p.font.size = Pt(10)
    p.font.color.rgb = text_col

    pb = slide.shapes.add_textbox(Inches(11.5), Inches(7.02), Inches(1.2), Inches(0.35))
    ptf = pb.text_frame
    pp = ptf.paragraphs[0]
    pp.alignment = PP_ALIGN.RIGHT
    pp.text = f"{page_num} / {total_pages}"
    pp.font.size = Pt(10)
    pp.font.color.rgb = text_col


def _merge_style_theme(base_theme: Dict[str, RGBColor], style: Any) -> Dict[str, RGBColor]:
    if not isinstance(style, dict):
        return base_theme
    merged = dict(base_theme)
    pr = hex_to_rgb(style.get("primaryHex"))
    if pr:
        merged["primary"] = RGBColor(pr[0], pr[1], pr[2])
        merged["primary_soft"] = RGBColor(
            min(255, int(pr[0] * 0.12 + 255 * 0.88)),
            min(255, int(pr[1] * 0.12 + 255 * 0.88)),
            min(255, int(pr[2] * 0.12 + 255 * 0.88)),
        )
    ac = hex_to_rgb(style.get("accentHex"))
    if ac:
        merged["accent"] = RGBColor(ac[0], ac[1], ac[2])
    return merged


def _add_rich_paragraph(
    p,
    text: str,
    font_size: float,
    dark_color: RGBColor,
    lead_color: RGBColor,
    bullet_prefix: str = "",
) -> None:
    cleaned = _clean_text(text)
    if bullet_prefix:
        r0 = p.add_run()
        r0.text = bullet_prefix
        r0.font.size = Pt(font_size)
        r0.font.bold = True
        r0.font.color.rgb = lead_color
    colon_idx = cleaned.find(":")
    if 1 < colon_idx <= 42:
        r_lead = p.add_run()
        r_lead.text = cleaned[: colon_idx + 1] + " "
        r_lead.font.size = Pt(font_size)
        r_lead.font.bold = True
        r_lead.font.color.rgb = dark_color

        r_body = p.add_run()
        r_body.text = cleaned[colon_idx + 1 :].strip()
        r_body.font.size = Pt(font_size)
        r_body.font.color.rgb = dark_color
    else:
        r_all = p.add_run()
        r_all.text = cleaned
        r_all.font.size = Pt(font_size)
        r_all.font.color.rgb = dark_color


def build_pptx_bytes(deck: Dict[str, Any], theme_key: str = "google_blue") -> bytes:
    if not isinstance(deck, dict):
        deck = {}
    deck_style = deck.get("style") if isinstance(deck.get("style"), dict) else {}
    t = _merge_style_theme(_get_theme(theme_key), deck_style)
    cover_bg_bytes = get_cover_background_bytes(
        theme_key,
        str(deck_style.get("bgStartHex") or ""),
        str(deck_style.get("bgEndHex") or ""),
        str(deck_style.get("accentHex") or ""),
    )
    content_bg_bytes = get_content_background_bytes(
        theme_key,
        str(deck_style.get("bgStartHex") or "") if not deck_style.get("coverOnly") else "",
        str(deck_style.get("bgEndHex") or "") if not deck_style.get("coverOnly") else "",
        str(deck_style.get("primaryHex") or ""),
        str(deck_style.get("accentHex") or ""),
    )

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    deck_title = _clean_text(deck.get("deckTitle"), "Báo cáo tổng hợp AI")
    subtitle = _clean_text(deck.get("subtitle"), "Tài liệu thuyết trình được tạo tự động từ kho tri thức doanh nghiệp")
    exec_summary = _clean_text(deck.get("executiveSummary"))
    raw_metrics = deck.get("metrics")
    metrics: List[Dict[str, Any]] = [m for m in raw_metrics if isinstance(m, dict)] if isinstance(raw_metrics, list) else []
    raw_slides = deck.get("slides")
    slides_data: List[Dict[str, Any]] = [s for s in raw_slides if isinstance(s, dict)][:20] if isinstance(raw_slides, list) else []

    has_summary_slide = bool(exec_summary or metrics)
    total_pages = 1 + (1 if has_summary_slide else 0) + len(slides_data)
    page_idx = 1

    # ── Slide 1: Executive Gradient Cover Slide ───────────────────────────────
    cover = prs.slides.add_slide(blank_layout)
    _apply_bg_image(cover, cover_bg_bytes, prs)

    accent_bar = cover.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.85), Inches(1.55), Inches(0.1), Inches(4.2))
    accent_bar.fill.solid()
    accent_bar.fill.fore_color.rgb = t["accent"]
    accent_bar.line.fill.background()

    badge = cover.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(1.2), Inches(1.55), Inches(3.55), Inches(0.44))
    badge.fill.solid()
    badge.fill.fore_color.rgb = t["accent"]
    badge.line.fill.background()
    btf = badge.text_frame
    btf.vertical_anchor = MSO_ANCHOR.MIDDLE
    bp = btf.paragraphs[0]
    bp.alignment = PP_ALIGN.CENTER
    bp.text = "BÁO CÁO TỔNG HỢP"
    bp.font.size = Pt(10.5)
    bp.font.bold = True
    bp.font.color.rgb = t["dark"]

    title_box = cover.shapes.add_textbox(Inches(1.2), Inches(2.25), Inches(9.8), Inches(2.1))
    ttf = title_box.text_frame
    ttf.word_wrap = True
    tp = ttf.paragraphs[0]
    tp.text = deck_title
    tp.font.size = Pt(30 if len(deck_title) > 65 else 36)
    tp.font.bold = True
    tp.font.color.rgb = RGBColor(255, 255, 255)

    sub_box = cover.shapes.add_textbox(Inches(1.2), Inches(4.5), Inches(9.5), Inches(1.35))
    stf = sub_box.text_frame
    stf.word_wrap = True
    sp = stf.paragraphs[0]
    sp.text = subtitle
    sp.font.size = Pt(15)
    sp.font.color.rgb = RGBColor(226, 232, 240)

    _add_footer(cover, deck_title, page_idx, total_pages, t, dark_mode=True)
    page_idx += 1

    # ── Slide 2: Executive Summary & KPI Cards ────────────────────────────────
    if has_summary_slide:
        s2 = prs.slides.add_slide(blank_layout)
        _apply_bg_image(s2, content_bg_bytes, prs)

        strip = s2.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.08))
        strip.fill.solid()
        strip.fill.fore_color.rgb = t["primary"]
        strip.line.fill.background()

        hdr = s2.shapes.add_textbox(Inches(0.6), Inches(0.42), Inches(12.0), Inches(0.65))
        htf = hdr.text_frame
        hp = htf.paragraphs[0]
        hp.text = "Tổng quan điều hành & Chỉ số chính"
        hp.font.size = Pt(24)
        hp.font.bold = True
        hp.font.color.rgb = t["dark"]

        if exec_summary:
            sum_card = s2.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.6), Inches(1.22), Inches(12.1), Inches(1.95))
            sum_card.fill.solid()
            sum_card.fill.fore_color.rgb = t["primary_soft"]
            sum_card.line.fill.background()

            left_line = s2.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.6), Inches(1.22), Inches(0.08), Inches(1.95))
            left_line.fill.solid()
            left_line.fill.fore_color.rgb = t["primary"]
            left_line.line.fill.background()

            st = s2.shapes.add_textbox(Inches(0.95), Inches(1.38), Inches(11.45), Inches(1.65))
            st_tf = st.text_frame
            st_tf.word_wrap = True
            p = st_tf.paragraphs[0]
            p.text = exec_summary
            p.font.size = Pt(13.5 if len(exec_summary) > 260 else 14.5)
            p.font.color.rgb = t["dark"]

        shown_metrics = metrics[:4]
        if shown_metrics:
            card_w = (12.1 - 0.3 * (len(shown_metrics) - 1)) / len(shown_metrics)
            top_y = Inches(3.42) if exec_summary else Inches(1.5)
            for idx, m in enumerate(shown_metrics):
                left_x = Inches(0.6 + idx * (card_w + 0.3))
                card = s2.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left_x, top_y, Inches(card_w), Inches(2.75))
                card.fill.solid()
                card.fill.fore_color.rgb = RGBColor(255, 255, 255)
                card.line.color.rgb = t["border"]
                card.line.width = Pt(1)

                top_accent = s2.shapes.add_shape(MSO_SHAPE.RECTANGLE, left_x, top_y, Inches(card_w), Inches(0.08))
                top_accent.fill.solid()
                top_accent.fill.fore_color.rgb = t["primary"]
                top_accent.line.fill.background()

                tb = s2.shapes.add_textbox(left_x + Inches(0.2), top_y + Inches(0.28), Inches(card_w - 0.4), Inches(2.25))
                tf = tb.text_frame
                tf.word_wrap = True
                p0 = tf.paragraphs[0]
                p0.text = _clean_text(m.get("label"))
                p0.font.size = Pt(11.5)
                p0.font.color.rgb = t["muted"]

                p1 = tf.add_paragraph()
                p1.space_before = Pt(8)
                val_str = _clean_text(m.get("value"), "—")
                p1.text = val_str
                p1.font.size = Pt(17 if len(val_str) > 12 else 23)
                p1.font.bold = True
                p1.font.color.rgb = t["primary"]

                note_str = _clean_text(m.get("note"))
                if note_str:
                    p2 = tf.add_paragraph()
                    p2.space_before = Pt(8)
                    p2.text = note_str
                    p2.font.size = Pt(11)
                    p2.font.color.rgb = t["muted"]

        _add_footer(s2, deck_title, page_idx, total_pages, t)
        page_idx += 1

    # ── Content Slides ────────────────────────────────────────────────────────
    for s_idx, item in enumerate(slides_data):
        item_style = item.get("style") if isinstance(item.get("style"), dict) else {}
        st = _merge_style_theme(t, item_style)
        slide_bg = (
            get_content_background_bytes(
                theme_key,
                str(item_style.get("bgStartHex") or ""),
                str(item_style.get("bgEndHex") or ""),
                str(item_style.get("primaryHex") or ""),
                str(item_style.get("accentHex") or ""),
            )
            if item_style
            else content_bg_bytes
        )
        sl = prs.slides.add_slide(blank_layout)
        _apply_bg_image(sl, slide_bg, prs)

        strip = sl.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.08))
        strip.fill.solid()
        strip.fill.fore_color.rgb = st["primary"]
        strip.line.fill.background()

        slide_title = _clean_text(item.get("title"), "Nội dung chi tiết")
        kicker = sl.shapes.add_textbox(Inches(0.6), Inches(0.24), Inches(6.0), Inches(0.28))
        kp = kicker.text_frame.paragraphs[0]
        kp.text = f"SLIDE {page_idx:02d}  •  PHÂN TÍCH CHI TIẾT"
        kp.font.size = Pt(9.5)
        kp.font.bold = True
        kp.font.color.rgb = st["primary"]

        hdr = sl.shapes.add_textbox(Inches(0.6), Inches(0.48), Inches(12.1), Inches(0.65))
        htf = hdr.text_frame
        htf.word_wrap = True
        hp = htf.paragraphs[0]
        hp.text = slide_title
        hp.font.size = Pt(23)
        hp.font.bold = True
        hp.font.color.rgb = st["dark"]

        layout_type = _clean_text(item.get("layout"), "bullets").lower()
        chart_data_raw = item.get("chartData")
        table_data_raw = item.get("tableData")
        raw_bullets = item.get("bullets")
        bullets: List[str] = (
            [_clean_text(b) for b in raw_bullets if _clean_text(b)]
            if isinstance(raw_bullets, list)
            else []
        )
        highlight = _clean_text(item.get("highlight"))

        has_chart = (
            isinstance(chart_data_raw, dict)
            and isinstance(chart_data_raw.get("labels"), list)
            and isinstance(chart_data_raw.get("values"), list)
            and len(chart_data_raw["labels"]) > 0
            and len(chart_data_raw["values"]) > 0
        )
        has_table = (
            isinstance(table_data_raw, dict)
            and isinstance(table_data_raw.get("headers"), list)
            and isinstance(table_data_raw.get("rows"), list)
            and len(table_data_raw["headers"]) > 0
            and len(table_data_raw["rows"]) > 0
        )

        body_max_h = Inches(4.55) if highlight else Inches(5.3)

        if has_chart:
            if bullets:
                card = sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.6), Inches(1.25), Inches(5.4), body_max_h)
                card.fill.solid()
                card.fill.fore_color.rgb = RGBColor(255, 255, 255)
                card.line.color.rgb = st["border"]
                card.line.width = Pt(1)

                btb = sl.shapes.add_textbox(Inches(0.85), Inches(1.45), Inches(4.9), body_max_h - Inches(0.35))
                btf = btb.text_frame
                btf.word_wrap = True
                for i, b in enumerate(bullets[:6]):
                    p = btf.paragraphs[0] if i == 0 else btf.add_paragraph()
                    p.space_after = Pt(10)
                    _add_rich_paragraph(p, b, 13, st["dark"], st["primary"], bullet_prefix="▪  ")

            pair_len = min(len(chart_data_raw["labels"]), len(chart_data_raw["values"]), 8)
            cdata = CategoryChartData()
            cdata.categories = [_clean_text(lbl, f"Mục {i+1}") for i, lbl in enumerate(chart_data_raw["labels"][:pair_len])]
            nums = [_safe_float(v) for v in chart_data_raw["values"][:pair_len]]
            cdata.add_series(_clean_text(chart_data_raw.get("title"), "Giá trị"), nums)
            chart_left = Inches(6.25) if bullets else Inches(1.0)
            chart_w = Inches(6.45) if bullets else Inches(11.3)
            chart_shape = sl.shapes.add_chart(
                XL_CHART_TYPE.COLUMN_CLUSTERED, chart_left, Inches(1.25), chart_w, body_max_h, cdata
            )
            chart = chart_shape.chart
            chart.has_legend = False
            if chart.plots and chart.plots[0].series:
                chart.plots[0].series[0].format.fill.solid()
                chart.plots[0].series[0].format.fill.fore_color.rgb = st["primary"]

        elif has_table:
            headers = [_clean_text(h) for h in table_data_raw["headers"][:6]]
            rows = [r for r in table_data_raw["rows"][:6] if isinstance(r, (list, tuple))]
            if rows:
                row_h = min(0.6, (4.4 if highlight else 5.2) / (len(rows) + 1))
                tbl_shape = sl.shapes.add_table(
                    len(rows) + 1, len(headers), Inches(0.6), Inches(1.25), Inches(12.1), Inches(row_h * (len(rows) + 1))
                )
                tbl = tbl_shape.table
                for c_idx, h_text in enumerate(headers):
                    cell = tbl.cell(0, c_idx)
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = st["primary"]
                    cell.text_frame.word_wrap = True
                    p = cell.text_frame.paragraphs[0]
                    p.text = h_text
                    p.font.size = Pt(11.5)
                    p.font.bold = True
                    p.font.color.rgb = RGBColor(255, 255, 255)
                for r_idx, row in enumerate(rows):
                    for c_idx in range(len(headers)):
                        val = _clean_text(row[c_idx]) if c_idx < len(row) else ""
                        cell = tbl.cell(r_idx + 1, c_idx)
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = st["primary_soft"] if r_idx % 2 == 0 else st["bg"]
                        cell.text_frame.word_wrap = True
                        p = cell.text_frame.paragraphs[0]
                        p.text = val
                        p.font.size = Pt(11)
                        p.font.color.rgb = st["dark"]

        elif layout_type == "timeline" and len(bullets) >= 2:
            steps = bullets[:4]
            n_steps = len(steps)
            gap = 0.3
            step_w = (12.1 - gap * (n_steps - 1)) / n_steps
            conn = sl.shapes.add_shape(
                MSO_SHAPE.RECTANGLE,
                Inches(0.6 + step_w / 2),
                Inches(1.75),
                Inches(12.1 - step_w),
                Inches(0.04),
            )
            conn.fill.solid()
            conn.fill.fore_color.rgb = st["accent"]
            conn.line.fill.background()

            for i, step_text in enumerate(steps):
                sx = Inches(0.6 + i * (step_w + gap))
                badge_c = sl.shapes.add_shape(MSO_SHAPE.OVAL, sx + Inches(step_w / 2 - 0.3), Inches(1.45), Inches(0.6), Inches(0.6))
                badge_c.fill.solid()
                badge_c.fill.fore_color.rgb = st["primary"]
                badge_c.line.fill.background()
                bt = badge_c.text_frame
                bt.vertical_anchor = MSO_ANCHOR.MIDDLE
                bp = bt.paragraphs[0]
                bp.alignment = PP_ALIGN.CENTER
                bp.text = f"0{i + 1}"
                bp.font.size = Pt(13)
                bp.font.bold = True
                bp.font.color.rgb = RGBColor(255, 255, 255)

                scard = sl.shapes.add_shape(
                    MSO_SHAPE.ROUNDED_RECTANGLE, sx, Inches(2.22), Inches(step_w), body_max_h - Inches(0.95)
                )
                scard.fill.solid()
                scard.fill.fore_color.rgb = RGBColor(255, 255, 255)
                scard.line.color.rgb = st["border"]
                scard.line.width = Pt(1)

                stb = sl.shapes.add_textbox(sx + Inches(0.18), Inches(2.4), Inches(step_w - 0.36), body_max_h - Inches(1.3))
                stf = stb.text_frame
                stf.word_wrap = True
                _add_rich_paragraph(stf.paragraphs[0], step_text, 12.5, st["dark"], st["primary"])

        elif layout_type == "two_column" and len(bullets) >= 2:
            mid = (len(bullets) + 1) // 2
            cols = [bullets[:mid], bullets[mid:]]
            for c_idx, col_bullets in enumerate(cols):
                cx = Inches(0.6 + c_idx * 6.2)
                ccard = sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, cx, Inches(1.25), Inches(5.9), body_max_h)
                ccard.fill.solid()
                ccard.fill.fore_color.rgb = RGBColor(255, 255, 255)
                ccard.line.color.rgb = st["border"]
                ccard.line.width = Pt(1)

                top_b = sl.shapes.add_shape(MSO_SHAPE.RECTANGLE, cx, Inches(1.25), Inches(5.9), Inches(0.08))
                top_b.fill.solid()
                top_b.fill.fore_color.rgb = st["primary"]
                top_b.line.fill.background()

                ctb = sl.shapes.add_textbox(cx + Inches(0.28), Inches(1.5), Inches(5.35), body_max_h - Inches(0.4))
                ctf = ctb.text_frame
                ctf.word_wrap = True
                for i, b in enumerate(col_bullets[:5]):
                    p = ctf.paragraphs[0] if i == 0 else ctf.add_paragraph()
                    p.space_after = Pt(11)
                    _add_rich_paragraph(p, b, 13.5, st["dark"], st["primary"], bullet_prefix="▪  ")

        else:
            # Modern 2x2 Bento Insight Grid (clean executive cards matching web preview)
            cards_data = bullets[:4] if bullets else ["Nội dung đang được tổng hợp."]
            n_cards = len(cards_data)
            cols_n = 2 if n_cards >= 2 else 1
            rows_n = math.ceil(n_cards / cols_n)
            gap_x, gap_y = 0.3, 0.28
            cw = (12.1 - gap_x * (cols_n - 1)) / cols_n
            ch = (float(body_max_h.inches) - gap_y * (rows_n - 1)) / rows_n

            for idx, b_text in enumerate(cards_data):
                r_i = idx // cols_n
                c_i = idx % cols_n
                cx = Inches(0.6 + c_i * (cw + gap_x))
                cy = Inches(1.25 + r_i * (ch + gap_y))

                card = sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, cx, cy, Inches(cw), Inches(ch))
                card.fill.solid()
                card.fill.fore_color.rgb = RGBColor(255, 255, 255)
                card.line.color.rgb = st["border"]
                card.line.width = Pt(1)

                left_bar = sl.shapes.add_shape(MSO_SHAPE.RECTANGLE, cx, cy, Inches(0.08), Inches(ch))
                left_bar.fill.solid()
                left_bar.fill.fore_color.rgb = st["primary"]
                left_bar.line.fill.background()

                num_badge = sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, cx + Inches(0.26), cy + Inches(0.22), Inches(0.46), Inches(0.32))
                num_badge.fill.solid()
                num_badge.fill.fore_color.rgb = st["primary_soft"]
                num_badge.line.fill.background()
                np_tf = num_badge.text_frame
                np_tf.vertical_anchor = MSO_ANCHOR.MIDDLE
                np_p = np_tf.paragraphs[0]
                np_p.alignment = PP_ALIGN.CENTER
                np_p.text = f"{idx + 1:02d}"
                np_p.font.size = Pt(10.5)
                np_p.font.bold = True
                np_p.font.color.rgb = st["primary"]

                btb = sl.shapes.add_textbox(cx + Inches(0.26), cy + Inches(0.64), Inches(cw - 0.5), Inches(max(0.8, ch - 0.78)))
                btf = btb.text_frame
                btf.word_wrap = True
                _add_rich_paragraph(btf.paragraphs[0], b_text, 13.5, st["dark"], st["primary"])

        notes = _clean_text(item.get("speakerNotes"))
        if notes:
            sl.notes_slide.notes_text_frame.text = notes

        _add_footer(sl, deck_title, page_idx, total_pages, t)
        page_idx += 1

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def build_docx_bytes(deck: Dict[str, Any], theme_key: str = "google_blue") -> bytes:
    if not isinstance(deck, dict):
        deck = {}
    t = _get_theme(theme_key)
    primary_rgb = DocxRGB(t["primary"][0], t["primary"][1], t["primary"][2])
    dark_rgb = DocxRGB(31, 31, 31)
    muted_rgb = DocxRGB(95, 99, 104)

    doc = Document()
    for sec in doc.sections:
        sec.top_margin = DocxInches(0.75)
        sec.bottom_margin = DocxInches(0.8)
        sec.left_margin = DocxInches(0.9)
        sec.right_margin = DocxInches(0.9)

    deck_title = _clean_text(deck.get("deckTitle"), "Báo cáo tổng hợp AI")
    subtitle = _clean_text(deck.get("subtitle"))
    exec_summary = _clean_text(deck.get("executiveSummary"))
    raw_metrics = deck.get("metrics")
    metrics: List[Dict[str, Any]] = [m for m in raw_metrics if isinstance(m, dict)] if isinstance(raw_metrics, list) else []
    raw_slides = deck.get("slides")
    slides_data: List[Dict[str, Any]] = [s for s in raw_slides if isinstance(s, dict)][:20] if isinstance(raw_slides, list) else []

    # Executive gradient header banner
    banner_bytes = get_cover_background_bytes(theme_key)
    doc.add_picture(io.BytesIO(banner_bytes), width=DocxInches(6.7), height=DocxInches(0.95))

    p_title = doc.add_paragraph()
    r_title = p_title.add_run(deck_title)
    r_title.font.size = DocxPt(22)
    r_title.font.bold = True
    r_title.font.color.rgb = primary_rgb

    if subtitle:
        p_sub = doc.add_paragraph()
        r_sub = p_sub.add_run(subtitle)
        r_sub.font.size = DocxPt(11.5)
        r_sub.font.color.rgb = muted_rgb

    if exec_summary:
        h = doc.add_heading("1. Tóm tắt điều hành", level=2)
        if h.runs:
            h.runs[0].font.color.rgb = primary_rgb
        p = doc.add_paragraph()
        r = p.add_run(exec_summary)
        r.font.size = DocxPt(11)
        r.font.color.rgb = dark_rgb

    if metrics:
        h = doc.add_heading("2. Chỉ số & Dữ liệu nổi bật", level=2)
        if h.runs:
            h.runs[0].font.color.rgb = primary_rgb
        tbl = doc.add_table(rows=1, cols=3)
        tbl.style = "Table Grid"
        hdr_cells = tbl.rows[0].cells
        for ci, hlabel in enumerate(["Chỉ số", "Giá trị", "Ghi chú"]):
            hdr_cells[ci].text = ""
            run = hdr_cells[ci].paragraphs[0].add_run(hlabel)
            run.font.bold = True
            run.font.size = DocxPt(10.5)
            run.font.color.rgb = primary_rgb
        for m in metrics[:12]:
            row_cells = tbl.add_row().cells
            row_cells[0].text = _clean_text(m.get("label"))
            row_cells[1].text = _clean_text(m.get("value"), "—")
            row_cells[2].text = _clean_text(m.get("note"))

    sec_num = 3
    for item in slides_data:
        h = doc.add_heading(f"{sec_num}. {_clean_text(item.get('title'), 'Nội dung')}", level=2)
        sec_num += 1
        if h.runs:
            h.runs[0].font.color.rgb = primary_rgb

        raw_bullets = item.get("bullets")
        if isinstance(raw_bullets, list):
            for b in raw_bullets[:10]:
                clean_b = _clean_text(b)
                if not clean_b:
                    continue
                bp = doc.add_paragraph(style="List Bullet")
                br = bp.add_run(clean_b)
                br.font.size = DocxPt(11)
                br.font.color.rgb = dark_rgb

        chart_data_raw = item.get("chartData")
        if (
            isinstance(chart_data_raw, dict)
            and isinstance(chart_data_raw.get("labels"), list)
            and isinstance(chart_data_raw.get("values"), list)
            and len(chart_data_raw["labels"]) > 0
            and len(chart_data_raw["values"]) > 0
        ):
            pair_len = min(len(chart_data_raw["labels"]), len(chart_data_raw["values"]), 10)
            chart_title = _clean_text(chart_data_raw.get("title"), "Bảng số liệu biểu đồ")
            ct = doc.add_paragraph()
            ctr = ct.add_run(chart_title)
            ctr.font.bold = True
            ctr.font.size = DocxPt(10.5)
            ctr.font.color.rgb = primary_rgb
            ctbl = doc.add_table(rows=pair_len + 1, cols=2)
            ctbl.style = "Table Grid"
            for ci, hv in enumerate(["Hạng mục", "Giá trị"]):
                ctbl.rows[0].cells[ci].text = ""
                chr_run = ctbl.rows[0].cells[ci].paragraphs[0].add_run(hv)
                chr_run.font.bold = True
                chr_run.font.size = DocxPt(10)
                chr_run.font.color.rgb = primary_rgb
            for ri in range(pair_len):
                lbl = _clean_text(chart_data_raw["labels"][ri], f"Mục {ri + 1}")
                num = _safe_float(chart_data_raw["values"][ri])
                num_str = str(int(num)) if num.is_integer() else f"{num:.2f}"
                ctbl.rows[ri + 1].cells[0].text = lbl
                ctbl.rows[ri + 1].cells[1].text = num_str

        table_data_raw = item.get("tableData")
        if (
            isinstance(table_data_raw, dict)
            and isinstance(table_data_raw.get("headers"), list)
            and isinstance(table_data_raw.get("rows"), list)
            and len(table_data_raw["headers"]) > 0
        ):
            headers = [_clean_text(x) for x in table_data_raw["headers"][:6]]
            rows = [r for r in table_data_raw["rows"][:10] if isinstance(r, (list, tuple))]
            if rows:
                tbl = doc.add_table(rows=len(rows) + 1, cols=len(headers))
                tbl.style = "Table Grid"
                for ci, hv in enumerate(headers):
                    tbl.rows[0].cells[ci].text = ""
                    hr = tbl.rows[0].cells[ci].paragraphs[0].add_run(hv)
                    hr.font.bold = True
                    hr.font.size = DocxPt(10)
                    hr.font.color.rgb = primary_rgb
                for ri, rdata in enumerate(rows):
                    for ci in range(len(headers)):
                        tbl.rows[ri + 1].cells[ci].text = _clean_text(rdata[ci]) if ci < len(rdata) else ""

        highlight = _clean_text(item.get("highlight"))
        if highlight:
            hp = doc.add_paragraph()
            hr = hp.add_run(f"Điểm nhấn: {highlight}")
            hr.font.italic = True
            hr.font.color.rgb = primary_rgb

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
