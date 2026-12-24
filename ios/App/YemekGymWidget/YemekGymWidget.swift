import SwiftUI
import WidgetKit

struct TodayEntry: TimelineEntry { let date: Date; let state: WidgetState }

struct TodayProvider: TimelineProvider {
    /// Galerideki örnek: gerçek kayıt gibi durmasın diye değer yok
    func placeholder(in context: Context) -> TodayEntry { TodayEntry(date: Date(), state: WidgetState()) }
    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(TodayEntry(date: Date(), state: WidgetStore.load()))
    }
    /// Veri değişince uygulama yeniler; saat başları yalnızca Filiz'in hâli ve gün dönümü içindir (pil dostu)
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        let now = Date(), cal = Calendar.current
        var dates = [now]
        if var next = cal.nextDate(after: now, matching: DateComponents(minute: 0, second: 0), matchingPolicy: .nextTime) {
            for _ in 0..<24 { dates.append(next); next = next.addingTimeInterval(3600) }
        }
        completion(Timeline(entries: dates.map { TodayEntry(date: $0, state: WidgetStore.load(at: $0)) }, policy: .atEnd))
    }
}

struct TodayEntryView: View {
    let entry: TodayEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let view = TodayWidgetView(state: entry.state, hour: Calendar.current.component(.hour, from: entry.date), small: family == .systemSmall)
            .widgetURL(URL(string: "yemekgym://action/dashboard"))
        if #available(iOS 17.0, *) {
            view.containerBackground(for: .widget) { TodayWidgetView.background(scheme) }
        } else {
            view.padding(14).frame(maxWidth: .infinity, maxHeight: .infinity).background(TodayWidgetView.background(scheme))
        }
    }
}

@main
struct YemekGymWidget: Widget {
    // Widget galerisi telefonun dilini izler
    private let turkish = Locale.preferredLanguages.first?.hasPrefix("tr") ?? true
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TodayWidget", provider: TodayProvider()) { TodayEntryView(entry: $0) }
            .configurationDisplayName("YemekGym")
            .description(turkish ? "Bugünkü kalori, su, adım ve protein" : "Today's calories, water, steps and protein")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
