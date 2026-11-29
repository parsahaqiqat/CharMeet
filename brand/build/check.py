import pathlib
OUT = pathlib.Path("_check"); OUT.mkdir(exist_ok=True)
r = lambda p: "../../" + p
items = [("logo/charmeet-en.png","#fff"),("logo/charmeet-fa.png","#fff"),("logo/charmeet-en-white.png","#121316"),("logo/charmeet-fa-white.png","#121316"),
         ("logo/charmeet-stacked.png","#fff"),("logo/charmeet-stacked-white.png","#121316"),("logo/charmeet-endorsed-en.png","#fff"),("logo/charmeet-endorsed-fa.png","#fff"),
         ("logo/charmeet-en-mono.png","#fff"),("logo/charmeet-clear-space.png","#fff")]
cells = "".join(f'<div style="background:{bg};padding:18px;display:flex;align-items:center;justify-content:center"><img src="{r(p)}" style="max-width:100%;max-height:190px"></div>' for p,bg in items)
syms = "".join(f'<div style="background:{bg};padding:12px;display:flex;justify-content:center"><img src="{r("logo/charmeet-"+s+".png")}" style="width:120px"></div>' for s,bg in [("symbol","#fff"),("symbol-small","#fff"),("symbol-tiny","#fff"),("symbol-on-dark","#121316"),("symbol-mono","#fff"),("symbol-mono-white","#121316")])
fav = "".join(f'<img src="{r(f"icons/app/favicon-{px}.png")}" style="width:{px}px;height:{px}px;image-rendering:pixelated">' for px in (16,32,48))
tiles = "".join(f'<img src="{r(p)}" style="width:{w}px;border-radius:{rad}px">' for p,w,rad in [("icons/app/apple-touch-icon.png",90,20),("icons/app/icon-192.png",96,22),("icons/app/maskable-512.png",96,48)])
html = (f'<!doctype html><body style="margin:0;padding:16px;background:#ccc"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">{cells}</div>'
        f'<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-top:8px">{syms}</div>'
        f'<div style="display:flex;gap:18px;align-items:flex-end;background:#fff;padding:14px;margin-top:8px">{fav}{tiles}<span style="background:#202124;padding:8px;display:flex;gap:10px;align-items:center">{fav}</span></div></body>')
(OUT / "logo.html").write_text(html, encoding="utf-8")
