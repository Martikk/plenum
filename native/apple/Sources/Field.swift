import BackgroundTasks
import Network
import SwiftUI

struct Login: Decodable { let token, ticket: String? }
struct Feed: Decodable {
  let scope: String
  let jobs: [Job]
}
@MainActor final class Field: ObservableObject {
  @Published var data = Snapshot()
  @Published var token = Storage.token()
  @Published var ticket: String?
  @Published var message = ""
  @Published var busy = false
  private let monitor = NWPathMonitor()
  init() {
    do { data = try Storage.read() } catch {
      message = "Cannot read this device. Restart before signing in."
      locked = true
    }
    monitor.pathUpdateHandler = { [weak self] path in
      if path.status == .satisfied { Task { @MainActor in await self?.sync() } }
    }
    monitor.start(queue: DispatchQueue(label: "reachability"))
  }
  private var locked = false
  func request(_ path: String, _ auth: String?, _ body: [String: String]? = nil) async throws
    -> Data
  {
    var req = URLRequest(
      url: URL(string: "https://plenum-api-045a77e0c8f2.herokuapp.com/api/" + path)!,
      timeoutInterval: 18)
    if let body {
      req.httpMethod = "POST"
      req.httpBody = try JSONEncoder().encode(body)
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    }
    if let auth { req.setValue("Bearer " + auth, forHTTPHeaderField: "Authorization") }
    let (bytes, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode
    if status == 401 { throw Problem.session }
    guard status == 200 else { throw Problem.network }
    return bytes
  }
  func commit(_ copy: Snapshot) throws {
    try Storage.save(copy)
    data = copy
  }
  func add(_ text: String, job: Int) -> Bool {
    var copy = data
    copy.notes.append(Note(job: job, text: text))
    do {
      try commit(copy)
      message = "Saved on device"
      schedule()
      Task { await sync() }
      return true
    } catch {
      message = "Could not save. Check device storage."
      return false
    }
  }
  func discard(_ id: String) {
    do {
      var next = data
      next.notes.removeAll { $0.id == id }
      try commit(next)
    } catch { message = "Device storage error" }
  }
  func signOut() {
    guard !busy, data.notes.isEmpty else { return }
    do {
      try Storage.store(nil)
      token = nil
      ticket = nil
      try commit(Snapshot())
      message = ""
    } catch { message = "Device storage error" }
  }
  func sync(credentials: [String: String]? = nil) async {
    guard !locked, !busy, credentials != nil || token != nil else { return }
    busy = true
    defer { busy = false }
    do {
      var access = token
      if let credentials {
        let reply = try await request(ticket == nil ? "auth/login" : "auth/2fa", nil, credentials)
        let login = try JSONDecoder().decode(Login.self, from: reply)
        if let t = login.ticket {
          ticket = t
          message = "Enter your authentication code"
          return
        }
        access = login.token
        ticket = nil
      }
      guard let access else { throw Problem.session }
      let feed = try JSONDecoder().decode(Feed.self, from: try await request("field/jobs", access))
      if !data.notes.isEmpty && feed.scope != data.scope { throw Problem.account }
      var copy = data
      copy.jobs = feed.jobs
      copy.scope = feed.scope
      copy.updated = Date()
      try commit(copy)
      if credentials != nil {
        try Storage.store(access)
        token = access
      }
      for note in data.notes {
        try Task.checkCancellation()
        guard data.jobs.contains(where: { $0.id == note.job }) else { continue }
        do {
          _ = try await request(
            "field/jobs/" + String(note.job) + "/notes", access,
            ["key": note.id, "text": note.text])
          var next = data
          next.notes.removeAll { $0.id == note.id }
          try commit(next)
        } catch Problem.network { continue }
      }
      message = data.notes.isEmpty ? "Up to date" : "Review pending notes or retry"
    } catch Problem.account {
      message = "Pending notes belong to another account. Sign in with the original account."
    } catch Problem.session {
      token = nil
      ticket = nil
      try? Storage.store(nil)
      message = "Sign in again. Pending changes are saved."
    } catch Problem.disk { message = "Device storage error" } catch {
      message = "Could not sync. Check your connection and retry."
    }
    if !data.notes.isEmpty { schedule() }
  }
  func schedule() {
    let req = BGAppRefreshTaskRequest(identifier: "ca.plenum.field.sync")
    req.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    try? BGTaskScheduler.shared.submit(req)
  }
}
