// A real WebKit window for the suites, driven over stdin (see playwright/sync_api.py beside this file).
// One JSON object a line comes in, and one goes out for each: {"id", "value"} or {"id", "error"}.
import AppKit
import WebKit

func call(_ target: NSObject, _ name: String, _ set: (IMP, Selector) -> Void) {
  let selector = NSSelectorFromString(name)
  if target.responds(to: selector) { set(target.method(for: selector), selector) }
}

/// macOS keeps a window within the screen, and some suites ask for more.
final class Window: NSWindow {
  override func constrainFrameRect(_ frame: NSRect, to screen: NSScreen?) -> NSRect { frame }
}

final class Page: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  let window: NSWindow
  let web: WKWebView
  var loaded: (() -> Void)?

  init(width: Double, height: Double, scale: Double, dark: Bool) {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    config.applicationNameForUserAgent = "Version/26.6 Safari/605.1.15"
    config.mediaTypesRequiringUserActionForPlayback = []
    // Page frames at the display's own rate: Safari's "Prefer Page Rendering Updates near 60fps", off.
    let all = (WKPreferences.self as AnyObject).perform(NSSelectorFromString("_features"))?.takeUnretainedValue() as? [NSObject] ?? []
    for feature in all where (feature.value(forKey: "key") as? String) == "PreferPageRenderingUpdatesNear60FPSEnabled" {
      call(config.preferences, "_setEnabled:forFeature:") { imp, selector in
        typealias Set = @convention(c) (AnyObject, Selector, Bool, AnyObject) -> Void
        unsafeBitCast(imp, to: Set.self)(config.preferences, selector, false, feature)
      }
    }
    let frame = NSRect(x: 0, y: 0, width: width, height: height)
    web = WKWebView(frame: frame, configuration: config)
    window = Window(contentRect: frame, styleMask: [.titled], backing: .buffered, defer: false)
    super.init()
    config.userContentController.add(self, name: "suite")
    web.navigationDelegate = self
    // Without these, a window behind another gets no frames, and every display draws at its own scale.
    call(web, "_setWindowOcclusionDetectionEnabled:") { imp, selector in
      typealias Set = @convention(c) (AnyObject, Selector, Bool) -> Void
      unsafeBitCast(imp, to: Set.self)(web, selector, false)
    }
    call(web, "_setOverrideDeviceScaleFactor:") { imp, selector in
      typealias Set = @convention(c) (AnyObject, Selector, CGFloat) -> Void
      unsafeBitCast(imp, to: Set.self)(web, selector, scale)
    }
    window.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
    window.title = "OneGlass suite"
    window.contentView = web
    window.isReleasedWhenClosed = false
    window.orderFront(nil)
  }
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    say(["event": message.body])
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    loaded?()
    loaded = nil
  }
}

func say(_ object: [String: Any]) {
  let data = try! JSONSerialization.data(withJSONObject: object, options: [.fragmentsAllowed])
  FileHandle.standardOutput.write(data + "\n".data(using: .utf8)!)
}

var pages: [Int: Page] = [:]
@MainActor func handle(_ ask: [String: Any]) async {
  let id = ask["id"] as! Int, name = ask["do"] as! String, key = ask["page"] as? Int ?? 0
  let number = { (name: String) in (ask[name] as? NSNumber)?.doubleValue ?? 0 }
  if name == "new" {
    pages[key] = Page(width: number("width"), height: number("height"), scale: number("scale"), dark: ask["dark"] as? Bool ?? false)
    return say(["id": id, "value": true])
  }
  guard let page = pages[key] else { return say(["id": id, "error": "no such page"]) }
  switch name {
  case "init":
    page.web.configuration.userContentController.addUserScript(
      WKUserScript(source: ask["source"] as! String, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    say(["id": id, "value": true])
  case "goto":
    page.loaded = { say(["id": id, "value": true]) }
    page.web.load(URLRequest(url: URL(string: ask["url"] as! String)!))
  case "eval":
    do {
      let value = try await page.web.callAsyncJavaScript(ask["source"] as! String, contentWorld: .page)
      say(["id": id, "value": value as? String ?? NSNull()])
    } catch {
      let info = (error as NSError).userInfo
      say(["id": id, "error": info["WKJavaScriptExceptionMessage"] as? String ?? "\(error)"])
    }
  case "shot":
    let config = WKSnapshotConfiguration()
    config.rect = CGRect(x: number("x"), y: number("y"), width: number("width"), height: number("height"))
    do {
      let image = try await page.web.takeSnapshot(configuration: config)
      let picture = NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(using: .png, properties: [:])!
      say(["id": id, "value": picture.base64EncodedString()])
    } catch { say(["id": id, "error": "\(error)"]) }
  case "size":
    page.window.setContentSize(NSSize(width: number("width"), height: number("height")))
    say(["id": id, "value": true])
  case "close":
    page.web.stopLoading()
    page.window.contentView = nil
    page.window.close()
    pages[key] = nil
    say(["id": id, "value": true])
  default: say(["id": id, "error": "can't \(name)"])
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Thread {
  while let line = readLine() {
    guard let ask = (try? JSONSerialization.jsonObject(with: line.data(using: .utf8)!)) as? [String: Any] else { continue }
    DispatchQueue.main.async { Task { @MainActor in await handle(ask) } }
  }
  exit(0)
}.start()
app.run()
