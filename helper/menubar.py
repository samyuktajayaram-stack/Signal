#!/usr/bin/env python3
"""Signal in the macOS menu bar, so listening shows up whatever app is in front.

`npm start` starts this for you on a Mac. It needs the small `rumps` library once:
    python3 -m pip install --user rumps

It only talks to Signal's helper on this computer (http://localhost:5190): it reads whether listening is on and
whether a post you saw on X or Instagram came up, and it can ask Signal to stop or to show that post again.
Nothing said is sent here.
"""
import json, os, signal, subprocess, sys, time, urllib.request, warnings
warnings.filterwarnings('ignore')  # PyObjC notes about colour pointers; harmless

try:
    import rumps
except ImportError:
    sys.stderr.write('rumps missing\n')
    sys.exit(3)

BASE = os.environ.get('SIGNAL_URL', 'http://localhost:5190')
LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'signal-logo.png')
ICONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'menubar-icons')
icon = lambda name: os.path.join(ICONS, name + '.png')


def get(path):
    try:
        with urllib.request.urlopen(BASE + path, timeout=0.4) as r:
            return json.loads(r.read().decode())
    except Exception:
        return None


def post(path, data):
    try:
        req = urllib.request.Request(BASE + path, data=json.dumps(data).encode(), headers={'content-type': 'application/json'})
        urllib.request.urlopen(req, timeout=0.6).read()
    except Exception:
        pass


# ---------------------------------------------------------------- the banner
# A small card in the top-right corner of the screen, over whatever app is in front, in the same look as the rest of
# Signal: a dark card with a hairline, the dotted-square logo, a quiet label and one plain line, all in Geist.
# It never shows the post itself. Clicking it opens the post; it goes away by itself after a few seconds.
TITLE = 'Sounds like a post you saw earlier'
BODY = 'We found a few cues on it. Worth a careful look before you pass it on.'


FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts')


def geist(size, weight='Regular'):
    """Geist, loaded from the study folder for this app only (nothing is installed on the Mac)."""
    from AppKit import NSFont
    if not getattr(geist, 'loaded', False):
        geist.loaded = True
        try:
            import ctypes
            from Foundation import NSURL
            ct = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/CoreText.framework/CoreText')
            ct.CTFontManagerRegisterFontsForURL.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_void_p]
            ct.CTFontManagerRegisterFontsForURL.restype = ctypes.c_bool
            for f in ('Geist-Regular.ttf', 'Geist-Medium.ttf'):
                ct.CTFontManagerRegisterFontsForURL(NSURL.fileURLWithPath_(os.path.join(FONTS, f)).__c_void_p__(), 1, None)  # 1 = this process only
        except Exception as e:
            sys.stderr.write(f'fonts: {e}\n')
    return NSFont.fontWithName_size_(f'Geist-{weight}', size) or NSFont.systemFontOfSize_(size)


class Banner:
    W, H = 372, 106

    def __init__(self, on_open):
        self.on_open = on_open
        self.panel = None
        self.until = 0  # when it goes away (checked by the app's own clock)

    def _build(self):
        import AppKit
        from AppKit import NSPanel, NSTextField, NSImageView, NSImage, NSColor, NSMakeRect, NSAttributedString

        owner = self
        rgb = lambda r, g, b, a=1.0: NSColor.colorWithSRGBRed_green_blue_alpha_(r / 255, g / 255, b / 255, a)

        class Card(AppKit.NSView):
            def mouseDown_(self, event):
                owner.clicked()

            def acceptsFirstMouse_(self, event):
                return True

        def label(text, x, y, w, h, font, color, kern=0, wrap=False):
            t = NSTextField.wrappingLabelWithString_(text) if wrap else NSTextField.labelWithString_(text)
            t.setFont_(font)
            t.setTextColor_(color)
            if kern:
                t.setAttributedStringValue_(NSAttributedString.alloc().initWithString_attributes_(text, {'NSKern': kern, 'NSFont': font, 'NSColor': color}))
            t.setFrame_(NSMakeRect(x, y, w, h))
            return t

        W, H = self.W, self.H
        panel = NSPanel.alloc().initWithContentRect_styleMask_backing_defer_(NSMakeRect(0, 0, W, H), (1 << 7), 2, False)  # borderless, non-activating
        panel.setOpaque_(False)
        panel.setBackgroundColor_(NSColor.clearColor())
        panel.setHasShadow_(True)
        panel.setLevel_(25)  # above normal windows
        panel.setCollectionBehavior_((1 << 0) | (1 << 8))  # every Space, and over full-screen apps
        panel.setHidesOnDeactivate_(False)  # panels hide whenever their app isn't active, and this helper never is
        panel.setFloatingPanel_(True)
        panel.setBecomesKeyOnlyIfNeeded_(True)

        card = Card.alloc().initWithFrame_(NSMakeRect(0, 0, W, H))
        card.setWantsLayer_(True)
        card.layer().setBackgroundColor_(rgb(28, 28, 28).CGColor())
        card.layer().setCornerRadius_(22)
        card.layer().setBorderWidth_(1)
        card.layer().setBorderColor_(rgb(255, 255, 255, 0.10).CGColor())

        logo = NSImageView.alloc().initWithFrame_(NSMakeRect(16, H - 16 - 32, 32, 32))
        logo.setImage_(NSImage.alloc().initWithContentsOfFile_(LOGO))
        card.addSubview_(logo)
        card.addSubview_(label('SIGNAL', 60, H - 31, W - 76, 14, geist(10.5, 'Medium'), rgb(110, 110, 110), kern=0.9))
        card.addSubview_(label(TITLE, 60, H - 51, W - 76, 20, geist(15, 'Medium'), rgb(237, 237, 237)))
        card.addSubview_(label(BODY, 16, 12, W - 32, 36, geist(13), rgb(154, 154, 154), wrap=True))
        panel.setContentView_(card)
        self.panel = panel

    def show(self):
        try:
            if self.panel is None:
                self._build()
            from AppKit import NSScreen, NSMakeRect
            vf = NSScreen.mainScreen().visibleFrame()
            x = vf.origin.x + vf.size.width - self.W - 14
            y = vf.origin.y + vf.size.height - self.H - 10
            self.panel.setFrame_display_(NSMakeRect(x, y, self.W, self.H), True)
            self.panel.setAlphaValue_(1.0)
            self.panel.orderFrontRegardless()
            self.until = time.time() + 10
        except Exception as e:  # if the card can't be drawn, fall back to a plain macOS notification
            sys.stderr.write(f'banner: {e}\n')
            subprocess.Popen(['osascript', '-e', f'display notification {json.dumps(BODY)} with title {json.dumps(TITLE)}'])

    def tick(self):
        if self.until and time.time() > self.until:
            self.hide()

    def hide(self):
        self.until = 0
        if self.panel is not None:
            self.panel.orderOut_(None)

    def clicked(self):  # clicking the card opens the post
        self.hide()
        self.on_open(None)


class Signal(rumps.App):
    def __init__(self):
        super().__init__('Signal', icon=icon('logo_4'), template=True, quit_button=None)
        self.live = {}
        self.frame = 0
        self.shown = None
        self.stir_until = 0
        self.last_ok = time.time()
        self.banner = Banner(self.take_look)
        self.status = rumps.MenuItem('Signal isn’t listening')
        self.came = rumps.MenuItem('')
        self.show = rumps.MenuItem('Take another look', callback=None)
        self.stop = rumps.MenuItem('Turn off', callback=None)
        self.menu = [self.status, self.came, None, self.show, self.stop, None,
                     rumps.MenuItem('Open the Atlas', callback=self.open_feed),
                     rumps.MenuItem('Quit the Signal menu', callback=rumps.quit_application)]

    @rumps.timer(0.5)
    def poll(self, _):
        self.banner.tick()
        live = get('/api/live')
        if live is None:
            # the study server has stopped: go with it, so an old copy never lingers in the menu bar
            if time.time() - self.last_ok > 6:
                rumps.quit_application()
            self.live = {}
            self.status.title = 'The study page isn’t running'
            return
        self.last_ok = time.time()
        if live.get('near'):
            self.stir_until = time.time() + 3
        self.live = live
        m = live.get('match')
        # a post came up while you're in another app: the small banner in the corner of the screen
        if m and m.get('away') and self.shown != m.get('id'):
            self.shown = m.get('id')
            print('Menu bar: showing the banner in the corner of the screen.', flush=True)
            self.banner.show()
        if not m:
            self.shown = None
        if m:
            self.status.title = 'Sounds like a post you saw earlier'
            self.came.title = 'We found a few cues on it'
            self.show.set_callback(self.take_look)
        else:
            self.status.title = 'Signal is on' if live.get('on') else 'Signal is off'
            self.came.title = 'It speaks up only about posts you’ve seen. Nothing is saved.' if live.get('on') else ''
            self.show.set_callback(None)
        self.stop.set_callback(self.stop_listening if live.get('on') else None)
        self.title = ''  # ambient: no word in the menu bar, only the logo

    @rumps.timer(0.13)
    def animate(self, _):
        live = self.live
        if live.get('match'):
            self.frame = (self.frame + 1) % 4
            self.icon = icon(f'match_{self.frame}')
        elif live.get('near') or time.time() < self.stir_until:  # talk turned to something it might know: it moves for a few seconds
            self.frame = (self.frame + 1) % 6
            self.icon = icon(f'listen_{self.frame}')
        elif self.icon != icon('logo_4'):
            self.icon = icon('logo_4')

    def take_look(self, _):
        m = self.live.get('match')
        if m:
            post('/api/live/cmd', {'show': m.get('id')})  # the extension opens Signal on it once the page loads
            if m.get('url'): subprocess.Popen(['open', '-a', 'Google Chrome', m['url']])
            else: subprocess.Popen(['open', '-a', 'Google Chrome'])

    def stop_listening(self, _):
        post('/api/live/cmd', {'stop': True})

    def open_feed(self, _):
        subprocess.Popen(['open', BASE + '/atlas'])


if __name__ == '__main__':
    signal.signal(signal.SIGINT, lambda *a: rumps.quit_application())
    signal.signal(signal.SIGTERM, lambda *a: rumps.quit_application())
    print('Menu bar: Signal is in the menu bar.', flush=True)
    Signal().run()
