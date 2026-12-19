import BackgroundTasks
import SwiftUI

@main struct FieldApp: App {
  @UIApplicationDelegateAdaptor(DeviceDelegate.self) var delegate
  @StateObject var field = Field()
  @Environment(\.scenePhase) var phase
  var body: some Scene {
    WindowGroup {
      Group {
        if !field.unlocked {
          VStack {
            Button("Unlock Drevark Field") { Task { await field.unlock() } }
            Text(field.message)
          }
        } else if field.token == nil {
          SignIn()
        } else {
          Jobs()
        }
      }.onReceive(NotificationCenter.default.publisher(for: .fieldToken)) { n in
        if let value = n.object as? String {
          Task { await field.device(value) }
        } else {
          field.message = "Push unavailable for this build"
        }
      }.environmentObject(field)
        .task { await field.sync() }
    }.onChange(of: phase) { _, state in
      if state == .background && UserDefaults.standard.bool(forKey: "lock") {
        field.unlocked = false
      }
      if state == .active { Task { await field.sync() } }
      if state == .background && field.token != nil { field.schedule() }
    }.backgroundTask(.appRefresh("ca.plenum.field.sync")) { await field.sync() }
  }
}
struct SignIn: View {
  @EnvironmentObject var field: Field
  @State private var email = ""
  @State private var password = ""
  @State private var code = ""
  var body: some View {
    NavigationStack {
      Form {
        Section {
          if let ticket = field.ticket {
            TextField("Code", text: $code).textContentType(.oneTimeCode)
            Button("Verify") {
              Task {
                await field.sync(credentials: ["ticket": ticket, "code": code])
                code = ""
              }
            }
            Button("Back") { field.ticket = nil }
          } else {
            TextField("Work email", text: $email).keyboardType(.emailAddress)
              .textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(
                .username)
            SecureField("Password", text: $password).textContentType(.password)
            Button("Sign in") {
              Task {
                let p = password
                password = ""
                await field.sync(credentials: [
                  "email": email.trimmingCharacters(in: .whitespaces), "password": p,
                ])
              }
            }.disabled(email.isEmpty || password.isEmpty)
          }
        } header: {
          Label("Technician access", systemImage: "person.badge.key")
        } footer: {
          Text(field.message)
        }
        if field.busy { ProgressView() }
      }.disabled(field.busy).navigationTitle("Drevark Field")
    }
  }
}
struct Jobs: View {
  @EnvironmentObject var field: Field
  @State var selected: Int?
  @State var query = ""
  @State var pending = false
  @State private var onlyPending = false
  var body: some View {
    let counts = Dictionary(grouping: field.data.notes, by: { $0.job }).mapValues { $0.count }
    let visible = field.jobs.filter { j in
      (!onlyPending || counts[j.id] != nil) && (query.isEmpty ||
        "\(j.site) \(j.address) \(j.id) \(j.task)".localizedCaseInsensitiveContains(query))
    }
    NavigationSplitView {
      List(selection: $selected) {
        Section {
          Button {
            Task { await field.sync() }
          } label: {
            Label(field.busy ? "Syncing…" : "Sync now", systemImage: "arrow.triangle.2.circlepath")
          }.disabled(field.busy)
          Button("Pending changes (\(field.data.notes.count))") { pending = true }
        } footer: {
          Text(field.message)
          if let date = field.data.updated { Text("Updated \(date.formatted())") }
        }
        Toggle("Only jobs with unsent changes", isOn: $onlyPending)
        ForEach(visible) { job in
          NavigationLink(value: job.id) {
            VStack(alignment: .leading, spacing: 5) {
              Text(job.site).font(.headline)
              Text("#\(job.id) · \(job.status)").foregroundStyle(.blue)
              if let count = counts[job.id] {
                Label("Unsent changes · \(count)", systemImage: "arrow.triangle.2.circlepath").font(.subheadline)
              }
              Text(job.address).foregroundStyle(.secondary)
              if let d = ISO8601DateFormatter().date(from: job.start) {
                Text(d.formatted())
              } else if !job.start.isEmpty {
                Text(job.start)
              }
            }.padding(.vertical, 5)
          }
        }
        if visible.isEmpty {
          Text(field.jobs.isEmpty ? "No open assignments" : "No matching jobs")
          if onlyPending || !query.isEmpty {
            Button("Clear filters") { query = ""; onlyPending = false }
          }
        }
      }.searchable(text: $query, prompt: "Site, task, address or work order")
        .navigationTitle("My jobs").refreshable { await field.sync() }
        .toolbar {
          Menu {
            Button("Enable assignment alerts") { Task { await field.alerts() } }
            Button(
              UserDefaults.standard.bool(forKey: "lock")
                ? "Disable device lock" : "Enable Face ID or device lock"
            ) {
              if UserDefaults.standard.bool(forKey: "lock") {
                UserDefaults.standard.set(false, forKey: "lock")
              } else {
                Task { await field.unlock(enable: true) }
              }
            }
            Button("Sign out", role: .destructive) { field.signOut() }.disabled(
              field.busy || !field.data.notes.isEmpty)
          } label: {
            Label("Settings", systemImage: "gearshape")
          }
        }
        .sheet(isPresented: $pending) { Queue() }
    } detail: {
      if let job = field.jobs.first(where: { $0.id == selected }) {
        Visit(job: job).id(job.id)
      } else {
        ContentUnavailableView("Select a job", systemImage: "wrench.and.screwdriver")
      }
    }
  }
}
struct Queue: View {
  @EnvironmentObject var field: Field
  @Environment(\.dismiss) var dismiss
  @State var remove: String?
  var body: some View {
    NavigationStack {
      List {
        Text(field.message)
        if field.data.notes.isEmpty { Text("All changes sent") }
        ForEach(field.data.notes) { n in
          VStack(alignment: .leading) {
            Text("#\(n.job)").bold()
            if let job = field.jobs.first(where: { $0.id == n.job }) {
              Text(job.site).font(.subheadline)
            } else {
              Text("Outside current assignments. Verify with dispatch before discarding.").font(.subheadline)
            }
            Text(n.text).textSelection(.enabled)
            Button("Discard", role: .destructive) { remove = n.id }.disabled(field.busy)
          }
        }
        Button("Retry") { Task { await field.sync() } }.disabled(field.busy)
      }.navigationTitle("Pending changes").toolbar { Button("Done") { dismiss() } }
        .confirmationDialog(
          "Discard this unsent change?",
          isPresented: Binding(get: { remove != nil }, set: { if !$0 { remove = nil } })
        ) {
          Button("Discard change", role: .destructive) { if let remove { field.discard(remove) } }
        }
    }
  }
}
extension Notification.Name { static let fieldToken = Notification.Name("FieldToken") }
final class DeviceDelegate: NSObject, UIApplicationDelegate {
  func application(
    _ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data
  ) {
    NotificationCenter.default.post(
      name: .fieldToken, object: token.map { String(format: "%02x", $0) }.joined())
  }
  func application(
    _ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    NotificationCenter.default.post(name: .fieldToken, object: nil)
  }
}
