import BackgroundTasks
import SwiftUI

@main struct FieldApp: App {
  @StateObject var field = Field()
  @Environment(\.scenePhase) var phase
  var body: some Scene {
    WindowGroup {
      Group { if field.token == nil { SignIn() } else { Jobs() } }.environmentObject(field)
        .task { await field.sync() }
    }.onChange(of: phase) { _, state in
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
      }.disabled(field.busy).navigationTitle("Plenum Field")
    }
  }
}
struct Jobs: View {
  @EnvironmentObject var field: Field
  @State var selected: Int?
  @State var query = ""
  @State var pending = false
  var body: some View {
    NavigationSplitView {
      List(selection: $selected) {
        Section {
          Button {
            Task { await field.sync() }
          } label: {
            Label(field.busy ? "Syncing…" : "Sync now", systemImage: "arrow.triangle.2.circlepath")
          }.disabled(field.busy)
          Button("Pending notes (\(field.data.notes.count))") { pending = true }
        } footer: {
          Text(field.message)
          if let date = field.data.updated { Text("Updated \(date.formatted())") }
        }
        ForEach(
          field.data.jobs.filter { j in
            query.isEmpty
              || "\(j.site) \(j.address) \(j.id)".localizedCaseInsensitiveContains(query)
          }
        ) { job in
          NavigationLink(value: job.id) {
            VStack(alignment: .leading, spacing: 5) {
              Text(job.site).font(.headline)
              Text("#\(job.id) · \(job.status)").foregroundStyle(.blue)
              Text(job.address).foregroundStyle(.secondary)
              if let d = ISO8601DateFormatter().date(from: job.start) {
                Text(d.formatted())
              } else if !job.start.isEmpty {
                Text(job.start)
              }
            }.padding(.vertical, 5)
          }
        }
        if field.data.jobs.isEmpty { Text("No open assignments") }
      }.searchable(text: $query, prompt: "Site, address or work order")
        .navigationTitle("My jobs").refreshable { await field.sync() }
        .toolbar {
          Button("Sign out") { field.signOut() }.disabled(field.busy || !field.data.notes.isEmpty)
        }
        .sheet(isPresented: $pending) { Queue() }
    } detail: {
      if let job = field.data.jobs.first(where: { $0.id == selected }) {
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
        if field.data.notes.isEmpty { Text("All notes sent") }
        ForEach(field.data.notes) { n in
          VStack(alignment: .leading) {
            Text("#\(n.job)").bold()
            Text(n.text).textSelection(.enabled)
            Button("Discard", role: .destructive) { remove = n.id }.disabled(field.busy)
          }
        }
        Button("Retry") { Task { await field.sync() } }.disabled(field.busy)
      }.navigationTitle("Pending notes").toolbar { Button("Done") { dismiss() } }
        .confirmationDialog(
          "Discard this unsent note?",
          isPresented: Binding(get: { remove != nil }, set: { if !$0 { remove = nil } })
        ) { Button("Discard note", role: .destructive) { if let remove { field.discard(remove) } } }
    }
  }
}
struct Visit: View {
  @EnvironmentObject var field: Field
  let job: Job
  @State var note = ""
  var body: some View {
    Form {
      Section(job.site) {
        Text(job.address)
        Text(job.task)
        if !job.instruction.isEmpty { Text(job.instruction) }
      }
      Section("Note for the office") {
        TextField("Work completed or follow-up needed", text: $note, axis: .vertical).lineLimit(
          4...10)
        Button("Save note") { if field.add(note, job: job.id) { note = "" } }.disabled(
          field.busy || note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            || note.utf16.count > 2000)
        Text(field.message).foregroundStyle(.secondary)
      }
    }.navigationTitle("WO #\(job.id)")
  }
}
