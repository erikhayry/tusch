Feature: Global instructions on Settings

  @REQ-489-1
  Scenario: Save instructions waits until the page has loaded
    When I open Settings and its scripts haven't loaded yet
    Then "Save instructions" can't be pressed yet
    When the scripts load
    Then "Save instructions" can be pressed
