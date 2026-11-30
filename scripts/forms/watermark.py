"""Adds the platform watermark (the CaseOrder mark, very light, centred behind the text of every page)
to the standard forms. Run after build-forms.cjs and rtl_fix.py:
    python3 scripts/forms/watermark.py public/forms/*.docx
The picture is word/media/caseorder-watermark.png; the filler keeps it (it only swaps the QR picture)."""
import sys, os, re, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PNG = open(os.path.join(HERE, "watermark.png"), "rb").read()
EMU = 4320000  # 12 cm
HDR = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="page"><wp:align>center</wp:align></wp:positionV><wp:extent cx="{EMU}" cy="{EMU}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="9001" name="CaseOrder watermark"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="9001" name="caseorder-watermark.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdWm"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{EMU}" cy="{EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p></w:hdr>'''
HDR_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdWm" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/caseorder-watermark.png"/></Relationships>'

for f in sys.argv[1:]:
    z = zipfile.ZipFile(f)
    names = z.namelist()
    if "word/header-wm.xml" in names:  # already there: refresh the picture only
        tmp = f + ".tmp"
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as o:
            for it in z.infolist():
                o.writestr(it, PNG if it.filename == "word/media/caseorder-watermark.png" else z.read(it.filename))
        z.close(); os.replace(tmp, f); print(f, "watermark refreshed"); continue
    doc = z.read("word/document.xml").decode()
    rels = z.read("word/_rels/document.xml.rels").decode()
    ct = z.read("[Content_Types].xml").decode()
    # one header holding the watermark, on every page
    rels = rels.replace("</Relationships>", '<Relationship Id="rIdHdrWm" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header-wm.xml"/></Relationships>')
    doc = re.sub(r"<w:headerReference [^>]*/>", "", doc)
    doc = doc.replace("<w:sectPr>", '<w:sectPr><w:headerReference w:type="default" r:id="rIdHdrWm"/>')
    doc = re.sub(r"(<w:sectPr [^>]*>)", r'\1<w:headerReference w:type="default" r:id="rIdHdrWm"/>', doc)
    if 'Extension="png"' not in ct:
        ct = ct.replace("<Default ", '<Default Extension="png" ContentType="image/png"/><Default ', 1)
    ct = ct.replace("</Types>", '<Override PartName="/word/header-wm.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>')
    tmp = f + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as o:
        for it in z.infolist():
            data = z.read(it.filename)
            if it.filename == "word/document.xml": data = doc.encode()
            elif it.filename == "word/_rels/document.xml.rels": data = rels.encode()
            elif it.filename == "[Content_Types].xml": data = ct.encode()
            o.writestr(it, data)
        o.writestr("word/header-wm.xml", HDR)
        o.writestr("word/_rels/header-wm.xml.rels", HDR_RELS)
        o.writestr("word/media/caseorder-watermark.png", PNG)
    z.close(); os.replace(tmp, f); print(f, "watermark added")
