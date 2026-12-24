import SwiftUI
import WidgetKit
#if canImport(AppIntents)
import AppIntents
#endif

@available(iOS 17.0, *)
struct AddWaterIntent: AppIntent {
    static var title: LocalizedStringResource = "+250 ml su"
    static var isDiscoverable: Bool = false
    func perform() async throws -> some IntentResult {
        WidgetStore.addWater()
        return .result() // sistem widget'ı kendiliğinden yeniler
    }
}

struct TodayWidgetView: View {
    let state: WidgetState
    let hour: Int
    let small: Bool
    @Environment(\.colorScheme) private var scheme

    private var ink: Color { scheme == .dark ? Color(white: 0.95) : Color(red: 0.106, green: 0.118, blue: 0.098) }
    private var muted: Color { scheme == .dark ? Color(white: 0.68) : Color(red: 0.353, green: 0.376, blue: 0.341) }
    private var track: Color { scheme == .dark ? Color(white: 0.24) : Color(red: 0.929, green: 0.941, blue: 0.933) }
    private var accent: Color { scheme == .dark ? Color(red: 0.204, green: 0.827, blue: 0.6) : Color(red: 0.18, green: 0.357, blue: 0.263) }
    static func background(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(red: 0.082, green: 0.094, blue: 0.122) : .white }

    private var en: Bool { state.english }
    private func number(_ v: Double) -> String {
        let f = NumberFormatter(); f.numberStyle = .decimal; f.maximumFractionDigits = 2; f.locale = Locale(identifier: en ? "en_GB" : "tr_TR")
        return f.string(from: NSNumber(value: v)) ?? String(v)
    }
    private func number(_ v: Int) -> String { number(Double(v)) }
    private func litres(_ ml: Int) -> String { number(Double(ml) / 1000) } // 250 ml → 0,25

    /// Resimler widget paketinde durur; uygulama içi önizleme de oradan okur
    private var filiz: UIImage? {
        let name = "w_\(state.mood(hour: hour).rawValue)_\(state.stage)"
        if let i = UIImage(named: name) { return i }
        guard let url = Bundle.main.builtInPlugInsURL?.appendingPathComponent("YemekGymWidget.appex"), let b = Bundle(url: url) else { return nil }
        return UIImage(named: name, in: b, compatibleWith: nil)
    }
    private var filizLabel: String {
        switch state.mood(hour: hour) {
        case .selam: return "Filiz"
        case .susuz: return en ? "Filiz is thirsty" : "Filiz susadı"
        case .ac: return en ? "Filiz is waiting for a meal" : "Filiz öğün bekliyor"
        case .telas: return en ? "Filiz is worried about your streak" : "Filiz serin için telaşlı"
        case .mutlu: return en ? "Filiz is happy, water goal met" : "Filiz mutlu, su hedefi tamam"
        }
    }
    private var title: String {
        if state.streak >= 2 {
            if state.fresh && state.eaten > 0 { return "🔥 \(state.streak)" + (en ? "-day streak" : " gün seri") }
            return en ? "🔥 Keep your \(state.streak)-day streak" : "🔥 \(state.streak) günlük seriyi koru"
        }
        return en ? "Today" : "Bugün"
    }
    private var left: Int { state.goal - state.eaten }
    private var kcal: String { state.goal > 0 ? number(abs(left)) : "—" }
    private var kcalLabel: String {
        if state.goal <= 0 { return en ? "Open the app" : "Uygulamayı aç" }
        return left >= 0 ? (en ? "kcal left" : "kcal kaldı") : (en ? "kcal over" : "kcal fazla")
    }

    private func bar(_ v: Int, _ goal: Int, _ color: Color, _ height: CGFloat) -> some View {
        let p = goal > 0 ? min(1, max(0, CGFloat(v) / CGFloat(goal))) : 0
        return GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(track)
                if p > 0 { Capsule().fill(color).frame(width: max(height, g.size.width * p)) }
            }
        }.frame(height: height).accessibilityHidden(true)
    }
    private func stat(_ label: String, _ value: String, _ v: Int, _ goal: Int, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).font(.system(size: 11)).foregroundColor(muted)
            Text(value).font(.system(size: 13, weight: .bold)).foregroundColor(ink).privacySensitive()
            bar(v, goal, color, 5)
        }.lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }
    private func pill(_ text: String, dark: Bool) -> some View {
        Text(text).font(.system(size: 13, weight: .bold)).lineLimit(1).fixedSize()
            .foregroundColor(dark ? (scheme == .dark ? .black : .white) : ink)
            .padding(.horizontal, 12).frame(height: 34)
            .background(Capsule().fill(dark ? accent : track))
    }
    /// iOS 17+: uygulamayı açmadan ekler. Daha eskide uygulamayı açıp ekler ("Geri al" çıkar).
    @ViewBuilder private var addWater: some View {
        if #available(iOS 17.0, *) {
            Button(intent: AddWaterIntent()) { pill(en ? "+ Water" : "+ Su", dark: true) }.buttonStyle(.plain)
        } else {
            Link(destination: URL(string: "yemekgym://action/water")!) { pill(en ? "+ Water" : "+ Su", dark: true) }
        }
    }
    private var face: some View {
        Group { if let i = filiz { Image(uiImage: i).resizable().scaledToFit() } else { Color.clear } }
            .accessibilityLabel(filizLabel)
    }
    private var calories: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.system(size: 11, weight: .medium)).foregroundColor(muted).lineLimit(1).minimumScaleFactor(0.7)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(kcal).font(.system(size: 26, weight: .bold, design: .rounded)).foregroundColor(ink).privacySensitive()
                Text(kcalLabel).font(.system(size: 12)).foregroundColor(muted)
            }.lineLimit(1).minimumScaleFactor(0.6)
        }.accessibilityElement(children: .combine)
    }

    var body: some View {
        if small {
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .top) {
                    face.frame(width: 50, height: 48)
                    Spacer(minLength: 0)
                    if #available(iOS 17.0, *) { addWater } // eski sürümde küçük widget'ta ayrı düğme olamaz
                }
                Spacer(minLength: 0)
                calories
                bar(state.eaten, state.goal, accent, 7)
            }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    face.frame(width: 50, height: 50)
                    calories.frame(maxWidth: .infinity, alignment: .leading)
                    addWater
                    Link(destination: URL(string: "yemekgym://action/photo")!) { pill(en ? "Meal" : "Öğün", dark: false) }
                }
                Spacer(minLength: 6)
                bar(state.eaten, state.goal, accent, 7)
                Spacer(minLength: 8)
                HStack(spacing: 10) {
                    stat(en ? "Water" : "Su", "\(litres(state.water)) / \(litres(state.waterGoal)) L", state.water, state.waterGoal, Color(red: 0.169, green: 0.498, blue: 0.659))
                    stat(en ? "Steps" : "Adım", number(state.steps), state.steps, state.stepsGoal, Color(red: 0.706, green: 0.392, blue: 0.11))
                    stat("Protein", state.proteinGoal > 0 ? "\(state.protein) / \(state.proteinGoal) g" : "\(state.protein) g", state.protein, state.proteinGoal, Color(red: 0.427, green: 0.31, blue: 0.761))
                }
            }
        }
    }
}
