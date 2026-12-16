Feature: Comic library

  @REQ-326-1
  Scenario: A first visit starts with an empty library
    Given I have never used the app
    When I open my library
    Then my library is empty
    And no comics are saved in this browser
