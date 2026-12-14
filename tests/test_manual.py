import docx

import manual


def test_manual_sections_match():
    assert len(manual.MANUAL['zh']) == len(manual.MANUAL['pt']) >= 10


def test_manual_text_has_rules():
    for lang in ('zh', 'pt'):
        t = manual.text(lang)
        assert 'Cancel' in t and 'br_vermelho' in t and 'Transfer of Processes' in t


def test_manual_export(tmp_path):
    f = manual.export_docx(tmp_path / 'm.docx')
    d = docx.Document(f)
    heads = [p.text for p in d.paragraphs if p.style.name.startswith('Heading')]
    assert len(heads) >= 20
    body = '\n'.join(p.text for p in d.paragraphs) + '\n'.join(c.text for tb in d.tables for r in tb.rows for c in r.cells)
    assert 'Cancel' in body and 'br_vermelho' in body
    assert body.index('Manual') < body.index('使用说明')   # 葡语在前
