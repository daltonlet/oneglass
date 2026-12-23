import Combine
import SwiftUI

// Draws what `in/page.json` (in the folder given as the last argument) says: a full-screen picture
// and pieces of Apple's glass over it. It polls for the next page and says in `in/shown` when it's
// up. Built and driven by compare.py.

struct Piece: Decodable, Identifiable {
  let x, y, w, h, r: CGFloat
  let kind: String
  let tint: [Double]?
  var id: String { "\(x),\(y),\(w),\(h),\(kind)" }
}

struct Page: Decodable {
  let id: String
  let dark: Bool
  let image: String
  let pieces: [Piece]
}

@main struct Rig: App {
  var body: some Scene { WindowGroup { Root() } }
}

struct Root: View {
  @State var page: Page?
  let dir = ProcessInfo.processInfo.arguments.last!
  let tick = Timer.publish(every: 0.05, on: .main, in: .common).autoconnect()

  var body: some View {
    ZStack(alignment: .topLeading) {
      if let page {
        Image(uiImage: UIImage(contentsOfFile: page.image)!).resizable().interpolation(.none)
          .frame(width: 440, height: 956)
        ForEach(page.pieces) { p in glass(p).offset(x: p.x, y: p.y) }
      }
    }
    .id(page?.id ?? "")
    .frame(width: 440, height: 956, alignment: .topLeading).ignoresSafeArea()
    .preferredColorScheme(page?.dark == true ? .dark : .light)
    .statusBarHidden().persistentSystemOverlays(.hidden)
    .onReceive(tick) { _ in
      guard let data = try? Data(contentsOf: URL(fileURLWithPath: dir + "/in/page.json")),
        let next = try? JSONDecoder().decode(Page.self, from: data), next.id != page?.id
      else { return }
      page = next
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
        try? next.id.write(toFile: dir + "/in/shown", atomically: true, encoding: .utf8)
      }
    }
  }

  @ViewBuilder func glass(_ p: Piece) -> some View {
    let base: Glass = p.kind == "clear" ? .clear : .regular
    let tinted = p.tint.map { base.tint(Color(.sRGB, red: $0[0], green: $0[1], blue: $0[2])) } ?? base
    let body = Color.clear.frame(width: p.w, height: p.h)
    if p.r < 0 {
      body.glassEffect(tinted, in: .capsule)
    } else {
      body.glassEffect(tinted, in: .rect(cornerRadius: p.r))
    }
  }
}
