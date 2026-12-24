import Foundation

/// Uygulama ile ana ekran widget'ının ortak deposu (App Group). Android'deki TodayWidget.java ile aynı kurallar.
struct WidgetState {
    var eaten = 0, goal = 0, water = 0, waterGoal = 0
    var steps = 0, stepsGoal = 0, protein = 0, proteinGoal = 0
    var streak = 0, stage = 1
    var english = false
    /// Değerler bugüne mi ait
    var fresh = false

    enum Mood: String { case selam, susuz, ac, telas, mutlu }

    /// Filiz'in hâli; eşikler TodayWidget.mood ile aynı
    func mood(hour: Int) -> Mood {
        guard goal > 0 else { return .selam }
        if streak >= 2 && eaten <= 0 && hour >= 20 { return .telas }
        // 08–22 arasına eşit yayılan su hedefinin yarısından azı içildiyse
        if waterGoal > 0 && hour >= 11 && Double(water) < Double(waterGoal) * min(1, Double(hour - 8) / 14) * 0.5 { return .susuz }
        if eaten <= 0 && hour >= 13 { return .ac }
        if waterGoal > 0 && water >= waterGoal { return .mutlu }
        return .selam
    }
}

enum WidgetStore {
    static let group = "group.com.yemekgym.app"
    static let waterStep = 250
    static var defaults: UserDefaults? { UserDefaults(suiteName: group) }

    static func day(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    static func load(at date: Date = Date()) -> WidgetState {
        guard let d = defaults else { return WidgetState() }
        var s = WidgetState()
        // Gün değiştiyse dünkü değerler gösterilmez: hedefler kalır, değerler sıfırlanır
        s.fresh = d.string(forKey: "date") == day(date)
        func today(_ k: String) -> Int { s.fresh ? d.integer(forKey: k) : 0 }
        s.eaten = today("kcalEaten"); s.water = today("water"); s.steps = today("steps"); s.protein = today("protein")
        s.goal = d.integer(forKey: "kcalGoal"); s.waterGoal = d.integer(forKey: "waterGoal")
        s.stepsGoal = d.integer(forKey: "stepsGoal"); s.proteinGoal = d.integer(forKey: "proteinGoal")
        s.streak = d.integer(forKey: "streak")
        s.stage = min(5, max(1, d.integer(forKey: "stage")))
        s.english = d.string(forKey: "lang") == "en"
        return s
    }

    /// Widget'taki "+ Su": uygulamayı açmadan 250 ml ekler. Miktar birikir, uygulama açılınca günlüğe aktarılır.
    static func addWater(now: Date = Date()) {
        guard let d = defaults else { return }
        let today = day(now)
        if d.string(forKey: "date") != today {
            d.set(today, forKey: "date")
            for k in ["kcalEaten", "water", "steps", "protein"] { d.set(0, forKey: k) }
        }
        var pending = d.integer(forKey: "pendingWater")
        let pendingDate = d.string(forKey: "pendingDate") ?? ""
        if pending > 0 && pendingDate != today {
            d.set(d.integer(forKey: "pendingWaterOld") + pending, forKey: "pendingWaterOld")
            d.set(pendingDate, forKey: "pendingDateOld")
            pending = 0
        }
        d.set(d.integer(forKey: "water") + waterStep, forKey: "water")
        d.set(pending + waterStep, forKey: "pendingWater")
        d.set(today, forKey: "pendingDate")
    }
}
