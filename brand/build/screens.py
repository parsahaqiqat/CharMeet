"""The redesigned CharMeet screens, in English and Persian, built from ui/charmeet.css on the token export.

    python screens.py -> screens/html/*.html, build/jobs/screens.json     then: node capture.mjs build/jobs/screens.json

Every screen fixes something in ui-inventory.md; the guidelines say which.
"""
from __future__ import annotations

import json

import segno

from cm import ROOT, n, write
from logo import latin_shape, persian_shape, symbol
from outline import shape_d
from shapely.ops import unary_union

W, H = 1440, 900
FA = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def fa(s):
    return str(s).translate(FA)


def ic(name, cls="i"):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#cm-{name}"/></svg>'


def sym(px, level="small"):
    return f'<svg viewBox="0 0 1024 1024" width="{px}" height="{px}" aria-hidden="true">{symbol(1024, level=level)}</svg>'


_WD = {}


def wordmark(lang):
    if lang not in _WD:
        if lang == "en":
            g, _ = latin_shape()
            b = g.bounds
            _WD[lang] = f'<svg class="word" viewBox="{n(b[0] - 6)} -276 {n(b[2] - b[0] + 12)} 300" aria-label="CharMeet"><path d="{shape_d(g)}" fill="currentColor" fill-rule="evenodd"/></svg>'
        else:
            letters, dots, fw = persian_shape()
            b = unary_union([letters, dots]).bounds
            _WD[lang] = (f'<svg class="word-fa" viewBox="{n(b[0] - 6)} {n(b[1] - 6)} {n(b[2] - b[0] + 12)} {n(b[3] - b[1] + 12)}" aria-label="چارمیت">'
                         f'<path d="{shape_d(letters)}" fill="currentColor" fill-rule="evenodd"/><path d="{shape_d(dots)}" fill="#FF5B23"/></svg>')
    return _WD[lang]


def face(size, col="var(--cm-wait)", speak=False, rot=0, empty=False):
    if empty:
        return (f'<svg class="fc" width="{size}" height="{size}" viewBox="0 0 100 100" aria-hidden="true"><path d="M10 2H78L98 22V88Q98 98 88 98H12Q2 98 2 88V12Q2 2 12 2Z" '
                f'fill="none" stroke="var(--cm-speak)" stroke-width="4" stroke-dasharray="10 8"/></svg>')
    mouth = ('<path d="M38 63A12 9 0 0 0 62 63Z" fill="#16171B"/>' if speak else '<rect x="40" y="67" width="20" height="4.5" fill="#16171B"/>')
    return (f'<svg class="fc" width="{size}" height="{size}" viewBox="0 0 100 100" aria-hidden="true" style="transform:rotate({rot}deg)">'
            f'<path d="M10 0H80L100 20V90Q100 100 90 100H10Q0 100 0 90V10Q0 0 10 0Z" fill="{col}"/>'
            f'<circle cx="33" cy="44" r="7.5" fill="#16171B"/><circle cx="67" cy="44" r="7.5" fill="#16171B"/>{mouth}</svg>')


def grid4(size, speaker=1, rots=(-3, 2, 2.5, -2)):
    return '<span class="grid4">' + "".join(face(size, "var(--cm-speak)" if i == speaker else "var(--cm-wait)", i == speaker, rots[i]) for i in range(4)) + "</span>"


def faces(k, size=22):
    return '<span class="faces">' + "".join(face(size) for _ in range(k)) + "</span>"


def av(t, speak=False, lg=False):
    return f'<span class="av{" lg" if lg else ""}{" speak" if speak else ""}">{t}</span>'


# ---------------------------------------------------------------- frames
def browser(name, body, theme="dark", lang="en", title="Overview", url="meet.chartaab.ir/home", w=W, h=H, overlay=""):
    chrome_bg = "#DEE1E6" if theme == "light" else "#1F2023"
    tab_bg = "#FFFFFF" if theme == "light" else "#35363A"
    txt = "#202124" if theme == "light" else "#E8EAED"
    d = "rtl" if lang == "fa" else "ltr"
    html = (f'<div class="win" style="width:{w}px;height:{h}px;display:grid;grid-template-rows:42px 40px minmax(0,1fr);border-radius:10px;overflow:hidden;'
            f'box-shadow:0 0 0 1px rgba(0,0,0,.2),0 30px 70px -30px rgba(0,0,0,.55);font-family:system-ui,Segoe UI,sans-serif">'
            f'<div style="background:{chrome_bg};display:flex;align-items:flex-end;padding:0 10px;gap:8px"><span style="display:flex;gap:7px;align-self:center;margin-right:8px">'
            f'<i style="width:12px;height:12px;border-radius:50%;background:#FF5F57"></i><i style="width:12px;height:12px;border-radius:50%;background:#FEBC2E"></i><i style="width:12px;height:12px;border-radius:50%;background:#28C840"></i></span>'
            f'<span style="display:flex;align-items:center;gap:8px;height:34px;padding:0 14px;background:{tab_bg};border-radius:9px 9px 0 0;color:{txt};font-size:12.5px;min-width:200px">{sym(16, "tiny")}<span>CharMeet</span></span></div>'
            f'<div style="background:{tab_bg};display:flex;align-items:center;padding:0 12px;border-bottom:1px solid rgba(0,0,0,.1)"><span style="flex:1;height:28px;border-radius:14px;background:{chrome_bg};display:flex;align-items:center;gap:8px;padding:0 14px;color:{txt};font-size:13px;opacity:.9">'
            f'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>{url}</span></div>'
            f'<div class="cm" data-theme="{theme}" lang="{lang}" dir="{d}" style="position:relative;min-height:0;display:grid">{body}{overlay}</div></div>')
    return dict(name=name, theme=theme, html=html)


def phone(body, theme="dark", lang="fa"):
    d = "rtl" if lang == "fa" else "ltr"
    return (f'<div style="width:390px;height:844px;border-radius:46px;padding:12px;background:#0B0C0E;box-shadow:0 30px 70px -30px rgba(0,0,0,.55)">'
            f'<div class="cm" data-theme="{theme}" lang="{lang}" dir="{d}" style="position:relative;width:366px;height:820px;border-radius:36px;overflow:hidden;display:grid;grid-template-rows:44px minmax(0,1fr)">'
            f'<div style="display:flex;justify-content:space-between;align-items:center;padding:0 26px;font:600 14px system-ui;direction:ltr">9:41<i style="width:18px;height:10px;border-radius:2px;background:currentColor;opacity:.8"></i></div>{body}</div></div>')


NAV = {"en": [("overview", "Overview"), ("calendar", "Calendar"), ("settings", "Settings"), ("admin", "Administration")],
       "fa": [("overview", "نمای کلی"), ("calendar", "تقویم"), ("settings", "تنظیمات"), ("admin", "مدیریت")]}


def sidebar(lang="en", active="overview"):
    items = "".join(f'<a class="nav"{" aria-current=" + chr(34) + "page" + chr(34) if k == active else ""}>{ic(k, "i i20")}<span>{t}</span></a>' for k, t in NAV[lang])
    who = ("نیما احمدی", "مدیر", "خروج") if lang == "fa" else ("Nima Ahmadi", "Administrator", "Sign out")
    return (f'<aside class="sb"><a class="brand">{sym(28)}{wordmark(lang)}</a>{items}<span class="spacer"></span>'
            f'<div class="profile">{av("ن" if lang == "fa" else "NA")}<span class="who"><b>{who[0]}</b><small>{who[1]}</small></span><span class="icon-btn" title="{who[2]}">{ic("sign-out", "i directional")}</span></div></aside>')


# ---------------------------------------------------------------- the overview
def overview(lang="en"):
    if lang == "en":
        live = (f'<div class="live">{grid4(30)}<div class="txt"><span class="speaking"><span class="pill live"><span class="dot"></span>Live</span>Sara is speaking</span>'
                f'<span class="ttl">Design review</span><span class="muted fine">10:00 to 10:45 Tehran time. Sara, Leila, Mahdi and you</span></div>'
                f'<span class="btn primary">{ic("video")}Join</span></div>')
        rows = [("13:30", "14:00", "Payroll check-in", "You're the organizer", 2, '<span class="pill soon">' + ic("clock", "i") + "Starts in 3 hours</span>"),
                ("16:00", "16:45", "Customer call, Pars Co.", "Guests can ask to join", 3, '<span class="pill scheduled">Scheduled</span>'),
                ("Sun", "09:00", "Quarterly planning", "Invitation from Sara Karimi", 6, '<span class="actions"><span class="btn secondary sm">' + ic("check") + 'Accept</span><span class="btn quiet sm">Decline</span></span>')]
        tabs = (f'<nav class="tabs" role="group" aria-label="Meetings"><span class="tab" aria-pressed="true">Upcoming meetings <span class="n">3</span></span>'
                f'<span class="tab" aria-pressed="false">Your invitations <span class="n">1</span></span><span class="tab" aria-pressed="false">History</span></nav>')
        head = (f'<div class="head"><div><h1>Today</h1><p>Saturday 29 November, times in Tehran (UTC+03:30)</p></div>'
                f'<div class="actions"><span class="btn secondary">{ic("instant")}Meet now</span><span class="btn primary">{ic("schedule")}Schedule a meeting</span></div></div>')
        side = (f'<aside class="panel" style="inline-size:300px"><h2>Your room</h2><p class="muted fine" style="margin:0">One link that’s always yours, for quick calls.</p>'
                f'<div class="secret"><code>meet.chartaab.ir/m/nima</code><span class="btn secondary sm">{ic("copy")}Copy</span></div>'
                f'<h2 style="margin-top:8px">Open a link</h2><span class="input ph">Paste a meeting link</span></aside>')
    else:
        live = (f'<div class="live">{grid4(30)}<div class="txt"><span class="speaking"><span class="pill live"><span class="dot"></span>در حال برگزاری</span>سارا صحبت می‌کند</span>'
                f'<span class="ttl"><bdi>بازبینی طراحی</bdi></span><span class="muted fine">{fa("10:00")} تا {fa("10:45")} به وقت تهران. سارا، لیلا، مهدی و شما</span></div>'
                f'<span class="btn primary">{ic("video")}ورود به جلسه</span></div>')
        rows = [(fa("13:30"), fa("14:00"), "هماهنگی حقوق و دستمزد", "شما برگزارکننده‌اید", 2, f'<span class="pill soon">{ic("clock")}{fa(3)} ساعت دیگر</span>'),
                (fa("16:00"), fa("16:45"), "تماس با مشتری، شرکت پارس", "مهمان‌ها می‌توانند درخواست ورود بدهند", 3, '<span class="pill scheduled">زمان‌بندی‌شده</span>'),
                ("فردا", fa("09:00"), "برنامه‌ریزی فصلی", "دعوت از سارا کریمی", 6, f'<span class="actions"><span class="btn secondary sm">{ic("check")}می‌پذیرم</span><span class="btn quiet sm">نمی‌پذیرم</span></span>')]
        tabs = (f'<nav class="tabs" role="group" aria-label="جلسه‌ها"><span class="tab" aria-pressed="true">جلسه‌های آینده <span class="n">{fa(3)}</span></span>'
                f'<span class="tab" aria-pressed="false">دعوت‌های شما <span class="n">{fa(1)}</span></span><span class="tab" aria-pressed="false">تاریخچه</span></nav>')
        head = (f'<div class="head"><div><h1>امروز</h1><p>شنبه {fa(8)} آذر {fa(1405)}، به وقت تهران</p></div>'
                f'<div class="actions"><span class="btn secondary">{ic("instant")}جلسهٔ فوری</span><span class="btn primary">{ic("schedule")}زمان‌بندی جلسه</span></div></div>')
        side = (f'<aside class="panel" style="inline-size:300px"><h2>اتاق شما</h2><p class="muted fine" style="margin:0">پیوندی که همیشه مال شماست، برای تماس‌های کوتاه.</p>'
                f'<div class="secret"><code>meet.chartaab.ir/m/nima</code><span class="btn secondary sm">{ic("copy")}کپی</span></div>'
                f'<h2 style="margin-top:8px">باز کردن پیوند</h2><span class="input ph">پیوند جلسه را اینجا بچسبانید</span></aside>')
    rowhtml = "".join(f'<a class="row"><span class="tm"><b>{a}</b><small>{b}</small></span><span class="ti"><b><bdi>{t}</bdi></b><small>{sub}</small></span>{faces(p)}{st}{ic("chevron-right", "i directional muted")}</a>' for a, b, t, sub, p, st in rows)
    return (f'<div class="app">{sidebar(lang)}<main class="main">{head}<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;min-height:0">'
            f'<div style="display:grid;gap:16px;align-content:start">{live}{tabs}<div class="rows">{rowhtml}</div></div>{side}</div></main></div>')


# ---------------------------------------------------------------- scheduling
def schedule():
    chips = "".join(f'<span class="chip" aria-pressed="{"true" if d == "30 min" else "false"}">{d}</span>' for d in ("15 min", "30 min", "45 min", "1 hour", "90 min"))
    invited = [("SK", "Sara Karimi", "Co-host"), ("LR", "Leila Rezaei", "Invited"), ("MS", "Mahdi Salehi", "Invited")]
    inv = "".join(f'<div class="li">{av(i)}<span class="grow"><b>{nm}</b><small>@{nm.split()[0].lower()}</small></span><span class="input" style="min-block-size:36px">{r}<span class="end">{ic("chevron-down")}</span></span><span class="icon-btn" title="Remove {nm}">{ic("close")}</span></div>' for i, nm, r in invited)
    form = (f'<div class="panel" style="max-inline-size:640px">'
            f'<div class="field"><span class="lab">Title</span><span class="input focus">Payroll check-in</span></div>'
            f'<div class="field"><span class="lab">Description</span><span class="input ph" style="min-block-size:72px;align-items:flex-start;padding-block:10px">What should people bring or read first?</span></div>'
            f'<div class="two"><div class="field"><span class="lab">Date</span><span class="input">{ic("calendar")}Saturday 29 November</span></div>'
            f'<div class="field"><span class="lab">Starts</span><span class="input">{ic("clock")}14:00</span><span class="hint">The next free half hour</span></div></div>'
            f'<div class="field"><span class="lab">Length</span><div class="chips">{chips}</div><span class="hint">Ends at 14:30. Change the start and the length stays.</span></div>'
            f'<div class="field"><span class="lab">Time zone</span><span class="input">{ic("time-zone")}Tehran <span class="muted">UTC+03:30</span><span class="end">{ic("chevron-down")}</span></span>'
            f'<span class="hint">Everyone sees the time in their own zone; you set it in yours.</span></div>'
            f'<label class="check" style="align-items:center"><span class="switch on"></span><span>Guests can ask to join<br><small class="muted">You let each one in from the waiting room.</small></span></label></div>')
    people = (f'<div class="panel" style="inline-size:420px"><h2>Invite members</h2><span class="input ph">{ic("search")}Search members</span>'
              f'<span class="hint muted fine">Up to 50 people, 10 of them co-hosts.</span><div class="list">{inv}</div></div>')
    body = (f'<div class="app">{sidebar("en")}<main class="main" style="overflow:hidden"><div class="head"><div><h1>Schedule a meeting</h1><p>The link is ready to share as soon as you save.</p></div>'
            f'<div class="actions"><span class="btn quiet">Cancel</span><span class="btn primary">{ic("check")}Create meeting</span></div></div>'
            f'<div style="display:flex;gap:24px;align-items:flex-start">{form}{people}</div></main></div>')
    return browser("schedule", body, "light", "en", url="meet.chartaab.ir/meetings/new")


# ---------------------------------------------------------------- meeting details, in Persian
def meeting_fa(overlay=""):
    people = [("س", "سارا کریمی", "میزبان همکار", True), ("ل", "لیلا رضایی", "دعوت‌شده", False), ("م", "مهدی صالحی", "دعوت‌شده", False)]
    pl = "".join(f'<div class="li">{av(i, sp)}<span class="grow"><b>{nm}</b><small>{r}</small></span></div>' for i, nm, r, sp in people)
    body = (f'<div class="app">{sidebar("fa")}<main class="main"><div class="head"><div><span class="pill scheduled">زمان‌بندی‌شده</span>'
            f'<h1 style="margin-top:10px"><bdi>هماهنگی حقوق و دستمزد</bdi></h1><p>{ic("clock")} امروز، {fa("14:00")} تا {fa("14:30")} به وقت تهران. <span class="role">{ic("host")}شما برگزارکننده‌اید</span></p></div>'
            f'<div class="actions"><span class="btn secondary">{ic("calendar-file")}فایل تقویم</span><span class="btn primary">{ic("video")}شروع جلسه</span></div></div>'
            f'<div style="display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px">'
            f'<div style="display:grid;gap:16px;align-content:start"><div class="panel"><h2>پیوند جلسه</h2><div class="secret"><code>meet.chartaab.ir/m/7Gk2pQ9rTw4xZ1vNb8LcDe</code><span class="btn secondary sm">{ic("copy")}کپی پیوند</span></div>'
            f'<p class="muted fine" style="margin:0">مهمان‌ها با این پیوند درخواست ورود می‌دهند و شما از اتاق انتظار راهشان می‌دهید.</p></div>'
            f'<div class="panel"><h2>مدیریت</h2><div class="list"><div class="li">{ic("rotate-link", "i i20")}<span class="grow"><b>تعویض پیوند</b><small>پیوند قبلی و فایل‌های تقویمِ فرستاده‌شده از کار می‌افتند.</small></span><span class="btn secondary sm">تعویض</span></div>'
            f'<div class="li">{ic("cancel-meeting", "i i20")}<span class="grow"><b>لغو جلسه</b><small>جلسه در تاریخچه می‌ماند و دعوت‌شده‌ها خبردار می‌شوند.</small></span><span class="btn danger-quiet sm">لغو جلسه</span></div></div></div></div>'
            f'<div class="panel"><h2>شرکت‌کنندگان</h2><div class="list"><div class="li">{av("ن", True)}<span class="grow"><b>نیما احمدی (شما)</b><small>برگزارکننده</small></span></div>{pl}</div>'
            f'<div class="note"><span>{ic("guest")}</span><p>مهمان‌ها می‌توانند درخواست ورود بدهند.</p></div></div></div></main></div>')
    return body


def cancel_fa():
    dlg = (f'<div class="scrim"></div><div class="dialog" role="alertdialog"><h2>از لغو این جلسه مطمئن هستید؟</h2>'
           f'<p style="margin:0"><bdi>«هماهنگی حقوق و دستمزد»</bdi> لغو می‌شود. {fa(3)} نفر دعوت‌شده خبردار می‌شوند، پیوند جلسه از کار می‌افتد و جلسه در تاریخچه می‌ماند.</p>'
           f'<div class="foot"><span class="btn secondary">انصراف</span><span class="btn danger">{ic("cancel-meeting")}لغو جلسه</span></div></div>')
    return browser("cancel-fa", meeting_fa(), "light", "fa", url="meet.chartaab.ir/meetings/…", overlay=dlg)


# ---------------------------------------------------------------- joining: guest, waiting room, the call
def public_header(lang):
    toggle = (f'<span class="btn quiet sm" lang="fa">{ic("language")}فارسی</span><span class="btn quiet sm">{ic("theme-system")}System</span>' if lang == "en"
              else f'<span class="btn quiet sm" lang="en">{ic("language")}English</span><span class="btn quiet sm">{ic("theme-system")}سیستم</span>')
    return f'<header style="display:flex;align-items:center;justify-content:space-between;padding:12px 24px;border-block-end:1px solid var(--cm-border)"><a class="brand" style="padding:0">{sym(28)}{wordmark(lang)}</a><span class="actions">{toggle}</span></header>'


def join_guest():
    level = '<span class="level">' + "".join(f'<i style="height:{h}px"></i>' for h in (5, 9, 14, 8, 4)) + "</span>"
    body = (f'<div style="display:grid;grid-template-rows:auto minmax(0,1fr)">{public_header("en")}<main style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:40px;padding:40px 64px;align-items:center">'
            f'<div style="display:grid;gap:12px"><div class="preview">{face(140, "var(--cm-wait)")}<div class="ctrls"><span class="cbtn on">{ic("mic", "i i20")}</span><span class="cbtn on">{ic("video", "i i20")}</span></div></div>'
            f'<div class="two"><span class="input">{ic("mic")}Built-in microphone<span class="end">{level}</span></span><span class="input">{ic("video")}FaceTime HD camera<span class="end">{ic("chevron-down")}</span></span></div></div>'
            f'<div style="display:grid;gap:18px;align-content:center"><h1>Meeting details</h1><p class="muted" style="margin:0">Hosted by Sara Karimi. Today, 10:00 to 10:45 your time.</p>'
            f'<div class="field"><span class="lab">Your name</span><span class="input focus">Arash Hosseini</span><span class="hint">The host sees this before letting you in.</span></div>'
            f'<span class="btn primary" style="justify-self:start">{ic("door")}Ask to join</span>'
            f'<div class="note"><span>{ic("info")}</span><p>Your camera and microphone stay on this page until you’re let in. You can change either once you’re in.</p></div>'
            f'<p class="muted fine" style="margin:0">Have an account? <a style="color:var(--cm-link)">Sign in</a> to go straight in.</p></div></main></div>')
    return browser("join-guest", body, "light", "en", url="meet.chartaab.ir/m/7Gk2pQ9rTw4xZ1vNb8LcDe")


def waiting_fa():
    grid = '<span class="grid4">' + face(70, "var(--cm-speak)", True, -3) + face(70, rot=2) + face(70, rot=2.5) + face(70, empty=True) + "</span>"
    body = (f'<div style="display:grid;grid-template-rows:auto minmax(0,1fr)">{public_header("fa")}<main style="display:grid;place-items:center;padding:32px">'
            f'<div style="display:grid;grid-template-columns:auto minmax(0,420px);gap:56px;align-items:center">{grid}'
            f'<div style="display:grid;gap:16px"><h1>جزئیات جلسه</h1><p style="margin:0;font-size:var(--size-body-large)"><b>در اتاق انتظارید.</b> به سارا کریمی خبر دادیم؛ به محض اینکه راهتان بدهد، وارد جلسه می‌شوید.</p>'
            f'<p class="muted" role="status" aria-live="polite" style="margin:0">{fa(3)} نفر داخل‌اند. {fa(2)} دقیقه است که منتظرید.</p>'
            f'<div class="note"><span>{ic("info")}</span><p>این صفحه را باز نگه دارید. اگر میزبان راهتان ندهد، همین‌جا به شما می‌گوییم.</p></div>'
            f'<div class="actions"><span class="btn secondary">{ic("mic")}میکروفون روشن</span><span class="btn quiet">ترک اتاق انتظار</span></div></div></div></main></div>')
    return browser("waiting-fa", body, "dark", "fa", url="meet.chartaab.ir/m/7Gk2pQ9rTw4xZ1vNb8LcDe/wait")


def live_host():
    tiles = [("Sara Karimi", True, "var(--cm-speak)"), ("Leila Rezaei", False, "var(--cm-wait)"), ("Mahdi Salehi", False, "var(--cm-wait)"), ("You", False, "var(--cm-wait)")]
    th = "".join(f'<div class="tile{" speaking" if sp else ""}">{face(120, col, sp, (-2, 2, 1.5, -1.5)[i])}<span class="name">{ic("mic") if sp else ic("mic-off")}{nm}</span></div>' for i, (nm, sp, col) in enumerate(tiles))
    side = (f'<aside class="side"><h2 style="font-size:16px;display:flex;align-items:center;gap:8px">{ic("door", "i i20")}Waiting room <span class="pill live" style="margin-inline-start:auto">2</span></h2>'
            f'<div class="knock">{av("AH")}<span class="grow"><b>Arash Hosseini</b><small>Guest, asked 1 minute ago</small></span></div>'
            f'<div class="actions"><span class="btn primary sm">{ic("let-in")}Let in</span><span class="btn sm" style="background:#2C2E35;color:#F1F1F3">Deny</span></div>'
            f'<div class="knock">{av("ZM")}<span class="grow"><b>Zahra Moradi</b><small>Member, just now</small></span></div>'
            f'<div class="actions"><span class="btn primary sm">{ic("let-in")}Let in</span><span class="btn sm" style="background:#2C2E35;color:#F1F1F3">Deny</span></div>'
            f'<span class="btn sm" style="background:transparent;color:#FF8A5E;justify-self:start;padding:0">Let everyone in</span>'
            f'<h2 style="font-size:16px;margin-top:12px;display:flex;gap:8px;align-items:center">{ic("people", "i i20")}In the meeting <span class="muted" style="margin-inline-start:auto">4</span></h2>'
            f'<div class="list" style="color:#F1F1F3">' + "".join(f'<div class="li" style="border-color:#2C2E33">{av(i, i == "SK")}<span class="grow"><b>{nm}</b><small style="color:#A4A6AD">{r}</small></span></div>' for i, nm, r in
                                                       (("SK", "Sara Karimi", "Co-host"), ("LR", "Leila Rezaei", "Member"), ("MS", "Mahdi Salehi", "Member"), ("NA", "Nima Ahmadi", "Host, you"))) + "</div></aside>")
    stage = (f'<div class="stage"><div class="stage-top">{sym(24)}<b>Design review</b><span class="muted" style="color:#A4A6AD;font-variant-numeric:tabular-nums">06:12</span>'
             f'<span class="rec"><i></i>Recording</span><span style="flex:1"></span><span class="btn sm" style="background:#2C2E35;color:#F1F1F3">{ic("link")}Copy link</span></div>'
             f'<div class="tiles">{th}</div>'
             f'<div class="toolbar"><span class="cbtn on" title="Microphone">{ic("mic", "i i20")}</span><span class="cbtn on" title="Camera">{ic("video", "i i20")}</span>'
             f'<span class="cbtn" title="Share screen">{ic("screen", "i i20")}</span><span class="cbtn" title="Raise hand">{ic("hand", "i i20")}</span>'
             f'<span class="cbtn" title="Chat">{ic("chat", "i i20")}</span><span class="cbtn" title="Participants">{ic("people", "i i20")}</span><span class="cbtn leave" title="Leave">{ic("leave", "i i20")}</span></div></div>')
    body = f'<div style="display:grid;grid-template-columns:minmax(0,1fr) 330px;background:var(--cm-call)">{stage}{side}</div>'
    return browser("live-host", body, "dark", "en", url="meet.chartaab.ir/m/7Gk2pQ9rTw4xZ1vNb8LcDe/live")


# ---------------------------------------------------------------- calendar, settings, security, admin, consent
def calendar():
    days = [("Sat", "29", 3, True), ("Sun", "30", 1, False), ("Mon", "1", 4, False), ("Tue", "2", 0, False), ("Wed", "3", 2, False), ("Thu", "4", 0, False), ("Fri", "5", 0, False)]
    strip = "".join(f'<span style="display:grid;justify-items:center;gap:6px;padding:10px 0;border-radius:12px;{"background:var(--cm-text);color:var(--cm-bg)" if sel else ""}"><small style="opacity:.75">{d}</small><b style="font-size:18px">{num}</b>'
                    f'<span style="display:flex;gap:3px;min-height:6px">' + "".join(f'<i style="width:6px;height:6px;border-radius:50%;background:{"var(--cm-speak)" if sel else "var(--cm-muted)"}"></i>' for _ in range(min(k, 3))) + "</span></span>" for d, num, k, sel in days)
    rows = [("10:00", "10:45", "Design review", '<span class="pill live"><span class="dot"></span>Live</span>', 4), ("13:30", "14:00", "Payroll check-in", '<span class="pill soon">In 3 hours</span>', 2),
            ("16:00", "16:45", "Customer call, Pars Co.", '<span class="pill scheduled">Scheduled</span>', 3)]
    rh = "".join(f'<a class="row"><span class="tm"><b>{a}</b><small>{b}</small></span><span class="ti"><b>{t}</b></span>{faces(p)}{st}{ic("chevron-right", "i directional muted")}</a>' for a, b, t, st, p in rows)
    body = (f'<div class="app">{sidebar("en", "calendar")}<main class="main"><div class="head"><div><h1>Calendar</h1><p>Times in Tehran (UTC+03:30). <a style="color:var(--cm-link)">Change</a></p></div>'
            f'<div class="actions"><span class="chips"><span class="chip" aria-pressed="true">Week</span><span class="chip" aria-pressed="false">All upcoming</span></span>'
            f'<span class="btn primary">{ic("schedule")}Schedule a meeting</span></div></div>'
            f'<div class="panel" style="gap:12px"><div style="display:flex;align-items:center;gap:8px"><span class="icon-btn">{ic("chevron-left", "i directional")}</span><b>29 November to 5 December</b><span class="icon-btn">{ic("chevron-right", "i directional")}</span><span style="flex:1"></span><span class="btn secondary sm">Today</span></div>'
            f'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">{strip}</div></div>'
            f'<div><h2 style="margin-bottom:8px">Saturday 29 November</h2><div class="rows">{rh}</div></div></main></div>')
    return browser("calendar", body, "light", "en", url="meet.chartaab.ir/calendar")


def settings_fa():
    sessions = [("این دستگاه", "کروم روی ویندوز، تهران، همین حالا", True), ("آیفون نیما", "سافاری، دیروز ساعت " + fa("18:20"), False)]
    sl = "".join(f'<div class="li">{ic("screen", "i i20")}<span class="grow"><b>{a}</b><small>{b}</small></span>' + ('<span class="pill ok">همین دستگاه</span>' if cur else '<span class="btn secondary sm">خروج از این دستگاه</span>') + "</div>" for a, b, cur in sessions)
    sel = lambda label, val: f'<div class="field"><span class="lab">{label}</span><span class="input">{val}<span class="end">{ic("chevron-down")}</span></span></div>'
    body = (f'<div class="app">{sidebar("fa", "settings")}<main class="main"><div class="head"><div><h1>تنظیمات</h1></div></div>'
            f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start">'
            f'<div class="panel"><h2>ظاهر و زبان</h2><div class="two">{sel("پوسته", "سیستم")}{sel("زبان", "فارسی")}</div>'
            f'<div class="two">{sel("تقویم", "هجری شمسی")}{sel("منطقهٔ زمانی", "تهران <span class=" + chr(34) + "muted" + chr(34) + " dir=" + chr(34) + "ltr" + chr(34) + ">UTC+03:30</span>")}</div>'
            f'<p class="muted fine" style="margin:0">زمان جلسه‌ها همیشه به وقت شما نشان داده می‌شود؛ اگر برگزارکننده جای دیگری باشد، وقت او هم کنارش می‌آید.</p></div>'
            f'<div class="panel"><h2>حساب</h2><div class="field"><span class="lab">نام نمایشی</span><span class="input">نیما احمدی</span></div>'
            f'<div class="field"><span class="lab">نام کاربری</span><span class="input ltr">nima</span></div><span class="btn primary" style="justify-self:start">ذخیرهٔ نمایه</span></div>'
            f'<div class="panel"><h2>احراز هویت دومرحله‌ای</h2><div class="note ok"><span>{ic("success")}</span><p>فعال است. ورود به حساب علاوه بر گذرواژه، کد برنامهٔ احراز هویت را هم می‌خواهد.</p></div>'
            f'<span class="btn danger-quiet" style="justify-self:start">غیرفعال کردن</span></div>'
            f'<div class="panel"><h2>نشست‌ها</h2><div class="list">{sl}</div><span class="btn quiet" style="justify-self:start">خروج از همهٔ دستگاه‌های دیگر</span></div></div></main></div>')
    return browser("settings-fa", body, "light", "fa", url="meet.chartaab.ir/settings")


def two_factor():
    q = segno.make("otpauth://totp/CharMeet:nima?secret=JBSWY3DPEHPK3PXP&issuer=CharMeet", error="m").svg_inline(scale=4, border=2, dark="#16171B", light="#FFFFFF")
    codes = ["8K2F-QW7D", "M4TX-9RPL", "C7VN-2HJE", "Q9WB-6ZKA", "T3YD-8NFU", "L5PS-4CGM", "H8RE-1XQV", "W2JK-7DTB"]
    cg = "".join(f'<code style="font:500 14px var(--cm-font-mono);padding:6px 10px;border-radius:6px;background:var(--cm-surface-raised)">{c}</code>' for c in codes)
    body = (f'<div class="app">{sidebar("en", "settings")}<main class="main"><div class="head"><div><h1>Two-factor authentication</h1><p>A code from your phone, as well as your password, every time you sign in.</p></div>'
            f'<div class="actions"><span class="btn quiet">Cancel setup</span></div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start">'
            f'<div class="panel"><h2>Scan, then type the code</h2><div style="display:flex;gap:20px;align-items:flex-start"><div style="padding:8px;border:1px solid var(--cm-border);border-radius:12px;background:#fff">{q}</div>'
            f'<div style="display:grid;gap:10px"><p style="margin:0">Scan this with an authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password.</p>'
            f'<div class="field"><span class="lab">Authenticator setup key</span><div class="secret"><code>JBSW Y3DP EHPK 3PXP</code><span class="btn secondary sm">{ic("copy")}Copy</span></div></div></div></div>'
            f'<div class="field"><span class="lab">Verification code</span><span class="input focus mono">482 9</span><span class="hint">Six digits from the app.</span></div>'
            f'<span class="btn primary" style="justify-self:start">Confirm setup</span></div>'
            f'<div class="panel"><h2>Recovery codes</h2><p class="muted" style="margin:0">If you lose your phone, each code signs you in once. They are shown only now.</p>'
            f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">{cg}</div><div class="actions"><span class="btn secondary sm">{ic("copy")}Copy codes</span><span class="btn secondary sm">{ic("download")}Download</span></div>'
            f'<label class="check"><span class="box on">{ic("check")}</span><span>I’ve saved these somewhere other than my phone</span></label><span class="btn primary" style="justify-self:start">Done</span></div></div></main></div>')
    return browser("two-factor", body, "light", "en", url="meet.chartaab.ir/settings")


def admin():
    accts = [("NA", "Nima Ahmadi", "nima", "Administrator", "ok", "Active", True), ("SK", "Sara Karimi", "sara", "Member", "ok", "Active", True),
             ("LR", "Leila Rezaei", "leila", "Member", "ok", "Active", False), ("AH", "Arash Hosseini", "arash", "Member", "soon", "Must change password", True),
             ("ZM", "Zahra Moradi", "zahra", "Member", "ended", "Disabled", False)]
    tr = "".join(f'<tr class="account-row"><td><span style="display:flex;gap:10px;align-items:center">{av(i)}<span style="display:grid;line-height:1.3"><b>{nm}</b><small class="muted mono">{u}</small></span></span></td>'
                 f'<td>{r}</td><td><span class="pill {st}">{lab}</span></td><td>{"Can create meetings" if mc else "<span class=muted>Can’t create meetings</span>"}</td><td><span class="icon-btn">{ic("more")}</span></td></tr>'
                 for i, nm, u, r, st, lab, mc in accts)
    audit = [("Sara Karimi", "changed guest access for Customer call, Pars Co.", "12 minutes ago"), ("Nima Ahmadi", "created the account arash", "Yesterday, 17:42"), ("Nima Ahmadi", "disabled zahra. Reason: left the company", "26 Nov, 15:03")]
    au = "".join(f'<div class="li"><span class="grow"><b>{a}</b><small>{b}</small></span><small>{c}</small></div>' for a, b, c in audit)
    body = (f'<div class="app">{sidebar("en", "admin")}<main class="main"><div class="head"><div><h1>Administration</h1><p>Accounts, workspace rules and a record of changes.</p></div>'
            f'<div class="actions"><span class="btn primary">{ic("person-add")}New account</span></div></div>'
            f'<div style="display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:20px;align-items:start"><div class="panel" style="padding:0;gap:0"><div style="display:flex;gap:8px;padding:16px 16px 8px"><span class="input ph" style="flex:1">{ic("search")}Search accounts</span></div>'
            f'<table class="table"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Meetings</th><th></th></tr></thead><tbody>{tr}</tbody></table></div>'
            f'<div style="display:grid;gap:16px"><div class="panel"><h2>Workspace policy</h2><label class="check" style="align-items:center"><span class="switch on"></span><span>Guests can ask to join meetings</span></label>'
            f'<div class="note ok"><span>{ic("success")}</span><p>Database ready. Video calls run on this server.</p></div></div>'
            f'<div class="panel"><h2>Recent changes</h2><div class="list">{au}</div><a style="color:var(--cm-link)">View all</a></div></div></div></main></div>')
    return browser("admin", body, "light", "en", url="meet.chartaab.ir/admin")


def mcp_fa():
    groups = [("خواندن", ["خواندن نمایهٔ شما", "خواندن جلسه‌ها و پیوندهای شما", "خروجی فایل تقویم جلسه‌ها"]),
              ("تغییر", ["ایجاد جلسه‌ها", "ویرایش جلسه‌های تحت مالکیت شما", "لغو جلسه‌های تحت مالکیت شما"]),
              ("مدیریت فضای کاری", ["خواندن سیاست مهمان فضای کاری", "تغییر سیاست مهمان فضای کاری"])]
    gh = "".join(f'<div style="display:grid;gap:10px"><b class="muted fine">{g}</b>' + "".join(f'<label class="check"><span class="box"></span><span>{x}</span></label>' for x in items) + "</div>" for g, items in groups)
    card = (f'<div class="panel" style="inline-size:620px;padding:28px;gap:18px"><div style="display:flex;gap:12px;align-items:center">{sym(36)}<h1 style="font-size:var(--size-title-3)">اتصال کلاینت MCP</h1></div>'
            f'<p style="margin:0"><b>Claude Desktop</b> می‌خواهد به حساب شما در چارمیت دسترسی پیدا کند.</p>'
            f'<p class="muted" style="margin:0">با حساب <bdi dir="ltr" class="mono">nima</bdi> وارد شده‌اید. نشانی بازگشت: <bdi dir="ltr" class="mono">http://localhost:33418/callback</bdi></p>'
            f'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px">{gh}</div>'
            f'<p class="fine muted" style="margin:0">{ic("info")} دست‌کم یک مجوز انتخاب کنید. فقط آنچه لازم است بدهید؛ بعداً از تنظیمات می‌توانید لغوش کنید.</p>'
            f'<div class="actions"><span class="btn primary" aria-disabled="true">تأیید دسترسی‌های انتخاب‌شده</span><span class="btn secondary">رد دسترسی</span><span class="btn quiet">تغییر حساب</span></div></div>')
    body = f'<div style="display:grid;grid-template-rows:auto minmax(0,1fr)">{public_header("fa")}<main style="display:grid;place-items:center">{card}</main></div>'
    return browser("mcp-fa", body, "light", "fa", url="meet.chartaab.ir/connect/mcp")


def signin(lang="en"):
    panel = (f'<div style="position:relative;background:#121316;overflow:hidden"><img src="../../art/sign-in-panel.svg" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">'
             f'<div style="position:absolute;inset-inline:64px;top:110px;color:#F1F1F3"><h2 style="font-size:42px;line-height:1.15">' +
             ("Your meetings,<br>on your server." if lang == "en" else "جلسه‌های شما،<br>روی سرور خودتان.") + "</h2></div></div>")
    if lang == "en":
        form = (f'<h1>Sign in</h1><p class="muted" style="margin:6px 0 0">Use the account your administrator gave you.</p><div style="display:grid;gap:16px;margin-top:28px">'
                f'<div class="field"><span class="lab">Username</span><span class="input">nima</span></div>'
                f'<div class="field"><span class="lab">Password</span><span class="input focus">••••••••••••••<span class="end" title="Show password">{ic("eye")}</span></span></div>'
                f'<span class="btn primary">Sign in</span><p class="muted fine" style="margin:0">No account, or forgot your password? Ask your workspace administrator.</p></div>')
    else:
        form = (f'<h1>ورود</h1><p class="muted" style="margin:6px 0 0">با حسابی که مدیر فضای کاری به شما داده وارد شوید.</p><div style="display:grid;gap:16px;margin-top:28px">'
                f'<div class="field"><span class="lab">نام کاربری</span><span class="input ltr">nima</span></div>'
                f'<div class="field"><span class="lab">گذرواژه</span><span class="input focus ltr">••••••••••••••<span class="end" title="نمایش گذرواژه">{ic("eye")}</span></span></div>'
                f'<span class="btn primary">ورود</span><p class="muted fine" style="margin:0">حساب ندارید یا گذرواژه را فراموش کرده‌اید؟ به مدیر فضای کاری بگویید.</p></div>')
    other = (f'<span class="btn quiet sm" lang="fa">{ic("language")}فارسی</span>' if lang == "en" else f'<span class="btn quiet sm" lang="en">{ic("language")}English</span>')
    body = (f'<div style="display:grid;grid-template-columns:minmax(0,1fr) 680px"><div style="display:grid;grid-template-rows:auto 1fr;padding:24px 40px">'
            f'<div style="display:flex;justify-content:space-between;align-items:center"><a class="brand" style="padding:0">{sym(30)}{wordmark(lang)}</a>{other}</div>'
            f'<div style="display:grid;align-content:center;justify-items:start;padding:0 80px"><div style="inline-size:380px;display:grid">{form}</div></div></div>{panel}</div>')
    return browser(f"sign-in-{lang}", body, "light", lang, url="meet.chartaab.ir/login")


def empty():
    body = (f'<div class="app">{sidebar("en")}<main class="main"><div class="head"><div><h1>Today</h1><p>Saturday 29 November, times in Tehran (UTC+03:30)</p></div></div>'
            f'<div style="display:grid;place-items:center;flex:1"><div style="display:grid;justify-items:center;gap:16px;text-align:center;max-width:44ch">'
            f'<span class="grid4" style="opacity:.9">{face(44, "var(--cm-wait)", rot=-3)}{face(44, empty=True)}{face(44, "var(--cm-wait)", rot=2.5)}{face(44, "var(--cm-wait)", rot=-2)}</span>'
            f'<h2 style="font-size:var(--size-title-3)">No meetings yet</h2><p class="muted" style="margin:0">Start a call now and share the link, or schedule one and invite your team. Meetings you’re invited to appear here too.</p>'
            f'<div class="actions"><span class="btn primary">{ic("instant")}Meet now</span><span class="btn secondary">{ic("schedule")}Schedule a meeting</span></div></div></div></main></div>')
    return browser("empty", body, "dark", "en")


def phones():
    ov = (f'<div style="display:flex;flex-direction:column;min-height:0">'
          f'<header style="display:flex;align-items:center;gap:8px;padding:6px 14px;border-block-end:1px solid var(--cm-border)"><span class="icon-btn">{ic("menu", "i i20")}</span><a class="brand" style="padding:0">{sym(24)}{wordmark("fa")}</a><span style="flex:1"></span>{av("ن")}</header>'
          f'<div style="padding:16px;display:grid;gap:14px"><h1 style="font-size:24px">امروز</h1>'
          f'<div class="live" style="flex-wrap:wrap;gap:14px">{grid4(26)}<div class="txt"><span class="speaking"><span class="pill live"><span class="dot"></span>در حال برگزاری</span></span><span class="ttl">بازبینی طراحی</span><span class="muted fine">سارا صحبت می‌کند</span></div>'
          f'<span class="btn primary" style="inline-size:100%">{ic("video")}ورود به جلسه</span></div>'
          f'<div class="rows">' + "".join(f'<a class="row" style="grid-template-columns:58px minmax(0,1fr) 20px"><span class="tm"><b>{a}</b></span><span class="ti"><b>{t}</b><small>{s}</small></span>{ic("chevron-right", "i directional muted")}</a>'
                                         for a, t, s in ((fa("13:30"), "هماهنگی حقوق و دستمزد", "شما برگزارکننده‌اید"), (fa("16:00"), "تماس با مشتری، شرکت پارس", "زمان‌بندی‌شده"))) + "</div></div>"
          f'<span class="btn primary" style="position:absolute;inset-inline-end:16px;bottom:28px;border-radius:24px;min-block-size:52px;box-shadow:var(--shadow-menu)">{ic("schedule")}زمان‌بندی</span></div>')
    wt = (f'<div style="display:grid;align-content:center;justify-items:center;gap:18px;padding:24px;text-align:center">'
          f'<span class="grid4">{face(64, "var(--cm-speak)", True, -3)}{face(64, rot=2)}{face(64, rot=2.5)}{face(64, empty=True)}</span>'
          f'<h1 style="font-size:24px">جزئیات جلسه</h1><p style="margin:0"><b>در اتاق انتظارید.</b> به محض اینکه سارا راهتان بدهد، وارد می‌شوید.</p>'
          f'<p class="muted fine" style="margin:0" role="status">{fa(3)} نفر داخل‌اند.</p><span class="btn secondary" style="inline-size:100%">ترک اتاق انتظار</span></div>')
    html = f'<div style="display:flex;gap:48px">{phone(ov, "dark")}{phone(wt, "dark")}</div>'
    return dict(name="phone-fa", theme="dark", html=html)


SCREENS = [
    browser("overview", overview("en"), "dark", "en"),
    browser("overview-fa", overview("fa"), "light", "fa"),
    schedule(),
    browser("meeting-fa", meeting_fa(), "light", "fa", url="meet.chartaab.ir/meetings/…"),
    cancel_fa(),
    join_guest(),
    waiting_fa(),
    live_host(),
    calendar(),
    settings_fa(),
    two_factor(),
    admin(),
    mcp_fa(),
    signin("en"),
    signin("fa"),
    empty(),
    phones(),
]


def fonts_css(prefix="../../fonts-src/"):
    return (f"@font-face{{font-family:'IBM Plex Sans';src:url('{prefix}IBMPlexSans[wdth,wght].ttf') format('truetype');font-weight:100 700;font-stretch:85% 100%}}"
            f"@font-face{{font-family:'IBM Plex Mono';src:url('{prefix}IBMPlexMono-Regular.ttf') format('truetype');font-weight:400}}"
            f"@font-face{{font-family:'IBM Plex Mono';src:url('{prefix}IBMPlexMono-Medium.ttf') format('truetype');font-weight:500}}"
            f"@font-face{{font-family:Vazirmatn;src:url('{prefix}Vazirmatn[wght].ttf') format('truetype');font-weight:100 900}}")


def page_html(s):
    bg = "#121316" if s["theme"] == "dark" else "#E9EAED"
    sprite = (ROOT / "icons" / "icons.svg").read_text(encoding="utf-8")
    return (f'<!doctype html><html><head><meta charset="utf-8"><title>{s["name"]}</title>'
            f'<link rel="stylesheet" href="../../tokens/charmeet.css"><link rel="stylesheet" href="../../ui/charmeet.css">'
            f'<style>{fonts_css()}html,body{{margin:0;background:{bg}}}#frame{{padding:40px;display:inline-block}}</style></head>'
            f'<body>{sprite}<div id="frame">{s["html"]}</div><script>document.fonts.ready.then(()=>document.body.dataset.ready=1)</script></body></html>')


def main():
    jobs = []
    for s in SCREENS:
        write(f"screens/html/{s['name']}.html", page_html(s))
        jobs.append(dict(html=f"screens/html/{s['name']}.html", png=f"screens/{s['name']}.png", sel="#frame", scale=1.5))
    write("build/jobs/screens.json", json.dumps(jobs, indent=0))
    print(len(SCREENS), "screens")


if __name__ == "__main__":
    main()
