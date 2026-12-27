"""Runs the suites in a real WebKit window on a Mac, where Playwright's WebKit isn't installed:

    PYTHONPATH=tests/webkit python tests/landing_browser.py --url http://127.0.0.1:4183 --browsers webkit

It stands in for the part of Playwright's API that most suites use: pages, scripts, waiting, pictures. There is no
mouse, keyboard or touch, so menu, controls, panels and keyboard need Playwright itself. The window has the system's
WebKit, draws at the display's rate and is compiled on first use (`window.swift`).
"""
import base64
import hashlib
import json
import os
import pathlib
import subprocess
import tempfile
import threading
import time

HERE = pathlib.Path(__file__).resolve().parent.parent
RUN = """const __show = (e) => (e && e.stack ? e.name + ': ' + e.message + '\\n' + e.stack : String(e));
let __v; const __s = %s;
try { __v = (0, eval)('(' + __s + '\\n)'); } catch (e) { if (!(e instanceof SyntaxError)) throw e; __v = (0, eval)(__s); }
if (typeof __v === 'function') __v = await __v(%s); else __v = await __v;
return JSON.stringify(%s);"""
ERRORS = """addEventListener('error', (e) => webkit.messageHandlers.suite.postMessage(['pageerror', e.message || 'error']));
addEventListener('unhandledrejection', (e) => webkit.messageHandlers.suite.postMessage(['pageerror', String(e.reason)]));
{ const plain = console.error; console.error = (...a) => { webkit.messageHandlers.suite.postMessage(['console', a.map(String).join(' ')]); plain(...a); }; }"""


class Error(Exception):
    pass


class TimeoutError(Error):
    pass


def program():
    source = HERE / 'window.swift'
    out = pathlib.Path(tempfile.gettempdir()) / f'oneglass-window-{hashlib.sha1(source.read_bytes()).hexdigest()[:12]}'
    if not out.exists():
        # (Suites side by side may each compile it.)
        mine = pathlib.Path(f'{out}.{os.getpid()}')
        subprocess.run(['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', str(source), '-o', str(mine)], check=True)
        mine.rename(out)
    return str(out)


class Message:
    def __init__(self, text):
        self.text, self.type = text, 'error'

    def __str__(self):
        return self.text


class Window:
    def __init__(self):
        self.process = subprocess.Popen([program()], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.replies, self.events, self.next, self.news = {}, [], 0, threading.Condition()
        threading.Thread(target=self.listen, daemon=True).start()

    def listen(self):
        for line in self.process.stdout:
            got = json.loads(line)
            with self.news:
                if 'event' in got:
                    self.events.append(got['event'])
                else:
                    self.replies[got['id']] = got
                self.news.notify_all()
        with self.news:
            self.process = None
            self.news.notify_all()

    def ask(self, what, timeout=90, **more):
        self.next += 1
        mine = self.next
        self.process.stdin.write(json.dumps({'id': mine, 'do': what, **more}) + '\n')
        self.process.stdin.flush()
        with self.news:
            if not self.news.wait_for(lambda: mine in self.replies or not self.process, timeout):
                raise TimeoutError(f'{what} took over {timeout} s')
            if mine not in self.replies:
                raise Error('the window is gone')
            got = self.replies.pop(mine)
        if 'error' in got:
            raise Error(got['error'])
        return got['value']


class Locator:
    def __init__(self, page, selector, index=0):
        self.page, self.selector, self.index = page, selector, index
        self.found = f'document.querySelectorAll({json.dumps(selector)})[{index}]'

    @property
    def first(self):
        return self

    def nth(self, index):
        return Locator(self.page, self.selector, index)

    def count(self):
        return self.page.evaluate(f'document.querySelectorAll({json.dumps(self.selector)}).length')

    def bounding_box(self):
        return self.page.evaluate(f'(() => {{ const r = {self.found}.getBoundingClientRect(); return {{ x: r.x, y: r.y, width: r.width, height: r.height }}; }})()')

    def screenshot(self, **_):
        return self.page.screenshot(clip=self.bounding_box())

    def scroll_into_view_if_needed(self):
        self.page.evaluate(f"{self.found}.scrollIntoView({{ block: 'nearest', behavior: 'instant' }})")

    def evaluate(self, script, arg=None):
        return self.page.evaluate(f'(__a) => ({script})({self.found}, __a)', arg)

    def click(self, **_):
        self.page.evaluate(f'{self.found}.click()')

    def dispatch_event(self, name):
        self.page.evaluate(f'{self.found}.dispatchEvent(new Event({json.dumps(name)}, {{ bubbles: true }}))')

    def get_attribute(self, name):
        return self.page.evaluate(f'{self.found}.getAttribute({json.dumps(name)})')

    def text_content(self):
        return self.page.evaluate(f'{self.found}.textContent')


class Page:
    def __init__(self, window, key, viewport=None, device_scale_factor=1, color_scheme='light', **_):
        self.window, self.key, self.handlers = window, key, {}
        self.viewport_size = viewport or {'width': 1280, 'height': 720}
        window.ask('new', page=key, scale=device_scale_factor, dark=color_scheme == 'dark', **self.viewport_size)
        window.ask('init', page=key, source=ERRORS)

    def tell(self):
        events, self.window.events = self.window.events, []
        for kind, text in events:
            for handler in self.handlers.get(kind, []):
                handler(Message(text))

    def on(self, kind, handler):
        self.handlers.setdefault(kind, []).append(handler)

    def add_init_script(self, script):
        self.window.ask('init', page=self.key, source=script)

    def goto(self, url, **_):
        self.window.ask('goto', timeout=30, page=self.key, url=url)
        self.url = url

    def reload(self, **_):
        self.goto(self.url)

    def evaluate(self, script, arg=None, returning='__v === undefined ? null : __v'):
        got = self.window.ask('eval', page=self.key, source=RUN % (json.dumps(script), json.dumps(arg), returning))
        self.tell()
        return json.loads(got) if got else None

    def wait_for_function(self, script, arg=None, timeout=30000, **_):
        until = time.time() + timeout / 1000
        while not self.evaluate(script, arg, '!!__v'):
            if time.time() > until:
                raise TimeoutError(f'still not: {script}')
            time.sleep(0.03)

    def wait_for_timeout(self, ms):
        time.sleep(ms / 1000)
        self.tell()

    def locator(self, selector):
        return Locator(self, selector)

    def click(self, selector, **_):
        Locator(self, selector).click()

    def query_selector(self, selector):
        return Locator(self, selector)

    def add_style_tag(self, content):
        self.evaluate("(css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }", content)

    def set_viewport_size(self, size):
        self.viewport_size = size
        self.window.ask('size', page=self.key, **size)

    def screenshot(self, clip=None, path=None, **_):
        got = base64.b64decode(self.window.ask('shot', page=self.key, **(clip or {'x': 0, 'y': 0, **self.viewport_size})))
        if path:
            pathlib.Path(path).write_bytes(got)
        return got

    def close(self):
        self.window.ask('close', page=self.key)


class Browser:
    def __init__(self):
        self.window, self.pages = Window(), 0

    def new_page(self, **options):
        self.pages += 1
        return Page(self.window, self.pages, **options)

    def close(self):
        if self.window.process:
            self.window.process.stdin.close()
            self.window.process.wait(5)


class Kind:
    def launch(self, **_):
        return Browser()


class Playwright:
    webkit = Kind()


class sync_playwright:
    def __enter__(self):
        return Playwright()

    def __exit__(self, *_):
        pass
