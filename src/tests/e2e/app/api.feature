Feature: The HTTP API

  @REQ-033
  Scenario: The API answers only the endpoints the UI calls
    When a client sends a request to each path under "/api"
    Then only the endpoints the UI calls answer
    And every other path gets 404 as JSON
