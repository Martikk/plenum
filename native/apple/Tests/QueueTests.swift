import XCTest
@testable import PlenumField

final class QueueTests: XCTestCase {
  struct Fixture: Decodable { let password: String; let items: [[String:String]] }
  @MainActor func testOfflineVisit() async throws {
    guard let url = Bundle(for: Self.self).url(forResource: "visit.local", withExtension:"json")
      else { throw XCTSkip("Local QA fixture required") }
    let fixture = try JSONDecoder().decode(Fixture.self, from: Data(contentsOf:url))
    let first = Field(testPort:4187)
    await first.sync(credentials:["email":"tech@plenum.demo","password":fixture.password])
    let job = try XCTUnwrap(first.jobs.first, first.message)
    let offline = Field(testPort:1)
    let t = Int(Date().timeIntervalSince1970 * 1000) - 5000000
    for (i,var item) in fixture.items.enumerated() {
      item["at"] = String(t + i + (i >= 3 ? 3600000 : 0))
      XCTAssertTrue(offline.add(item["kind"]!, job:job.id, action:item), offline.message)
    }
    await offline.sync()
    let restarted = Field(testPort:4187)
    XCTAssertEqual(restarted.data.notes.count,9)
    XCTAssertFalse(restarted.jobs.contains { $0.id == job.id })
    await restarted.sync()
    XCTAssertTrue(restarted.data.notes.isEmpty,restarted.message)
    await restarted.sync()
    XCTAssertFalse(restarted.jobs.contains { $0.id == job.id })
    restarted.signOut()
  }
}
