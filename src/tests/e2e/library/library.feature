Feature: Comic library

  @REQ-326-1
  Scenario: A first visit starts with an empty library
    Given I have never used the app
    When I open my library
    Then my library is empty
    And no comics are saved in this browser

  @REQ-026
  Scenario: Corrupt stored comics are kept aside and I start over
    Given my browser holds corrupt comic data
    When I open my library
    Then my library is empty
    And a copy of the corrupt data is kept aside
