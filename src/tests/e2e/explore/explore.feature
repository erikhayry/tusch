Feature: Exploring the app

  @REQ-383-1
  Scenario: A robot explores the app and finds no errors
    Given the app runs with the mocked AI
    When a robot clicks and types its way through it for 2 minutes
    Then it finds no console errors, failed requests, uncaught exceptions or pages that scroll sideways
