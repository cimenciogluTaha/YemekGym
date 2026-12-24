import Capacitor
import SwiftUI
import UIKit
import WidgetKit

/// Uygulamanın günlük özetini widget'a yazar (Android: WidgetBridgePlugin.java)
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takePendingWater", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKeepAwake", returnType: CAPPluginReturnPromise)
    ]

    @objc func update(_ call: CAPPluginCall) {
        guard let d = WidgetStore.defaults else { call.reject("App Group yok"); return }
        d.set(call.getString("date") ?? "", forKey: "date")
        for k in ["kcalEaten", "kcalGoal", "water", "waterGoal", "steps", "stepsGoal", "protein", "proteinGoal", "streak"] {
            d.set(call.getInt(k) ?? 0, forKey: k)
        }
        d.set(call.getInt("stage") ?? 1, forKey: "stage")
        d.set(call.getString("lang") ?? "tr", forKey: "lang")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// Widget'tan uygulama kapalıyken eklenen suyu verir ve sıfırlar
    @objc func takePendingWater(_ call: CAPPluginCall) {
        guard let d = WidgetStore.defaults else { call.reject("App Group yok"); return }
        let r: [String: Any] = [
            "ml": d.integer(forKey: "pendingWater"), "date": d.string(forKey: "pendingDate") ?? "",
            "oldMl": d.integer(forKey: "pendingWaterOld"), "oldDate": d.string(forKey: "pendingDateOld") ?? ""
        ]
        d.set(0, forKey: "pendingWater")
        d.set(0, forKey: "pendingWaterOld")
        call.resolve(r)
    }

    /// Canlı antrenmanda ekran açık kalsın
    @objc func setKeepAwake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on; call.resolve() }
    }
}

/// Main.storyboard bu sınıfı açar; uygulamanın kendi eklentisi burada kaydedilir
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
    }

    #if DEBUG
    /// Yalnızca deneme derlemesi (tools/iphone-ekran.mjs): widget'ı gerçek ortak veriyle ekranda gösterir
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard CommandLine.arguments.contains("--widget-onizleme"), presentedViewController == nil else { return }
        let before = WidgetStore.load()
        WidgetStore.addWater() // widget'taki "+ Su" düğmesinin yaptığı iş
        let host = UIHostingController(rootView: WidgetPreviewScreen(before: before, after: WidgetStore.load()))
        host.modalPresentationStyle = .fullScreen
        present(host, animated: false)
    }
    #endif
}

#if DEBUG
private struct WidgetPreviewScreen: View {
    let before: WidgetState, after: WidgetState
    private func card(_ s: WidgetState, _ hour: Int, small: Bool, dark: Bool) -> some View {
        TodayWidgetView(state: s, hour: hour, small: small).padding(16)
            .frame(width: small ? 158 : 338, height: 158)
            .background(TodayWidgetView.background(dark ? .dark : .light)).clipShape(RoundedRectangle(cornerRadius: 22))
            .environment(\.colorScheme, dark ? .dark : .light)
    }
    var body: some View {
        var full = after; full.water = full.waterGoal; full.eaten = 1240; full.streak = 7; full.protein = 80; full.proteinGoal = 120; full.steps = 6400; full.fresh = true; full.stage = 4
        var worried = before; worried.streak = 7; worried.eaten = 0; worried.stage = 3
        return VStack(spacing: 12) {
            card(before, 10, small: false, dark: false)
            card(after, 14, small: false, dark: true)
            card(full, 15, small: false, dark: false)
            HStack(spacing: 22) { card(worried, 21, small: true, dark: false); card(full, 15, small: true, dark: true) }
        }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.gray.ignoresSafeArea())
    }
}
#endif
