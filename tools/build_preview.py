# Builds preview/index.html: the app with a fake in-memory backend, for a quick look without Supabase.
import pathlib
r = pathlib.Path(__file__).resolve().parent.parent
html = (r/'index.html').read_text()
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (r/'style.css').read_text() + '\n.pvnote{background:#1c1a1d;color:#fff;text-align:center;font-size:14px;padding:6px 12px}</style>')
html = html.replace('<body>\n', '<body>\n<div class="pvnote">Önizleme: sorular örnektir, yaptığın değişiklikler kaydedilmez.</div>\n', 1)
html = html.replace('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>\n', '')
html = html.replace('<script src="config.js"></script>', '<script>\n' + (r/'preview/mock.js').read_text() + '\n</script>')
html = html.replace('<script src="app.js"></script>', '<script>\n' + (r/'app.js').read_text() + '\n</script>')
(r/'preview/index.html').write_text(html)
print('ok', len(html))
