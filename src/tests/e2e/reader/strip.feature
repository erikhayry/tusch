Feature: Reading a quick strip

  @REQ-585-1
  Scenario: The viewer shows a quick strip's panels in one row
    Given I made a quick strip from the article "https://example.com/article"
    When I open the viewer on a wide screen
    Then the title sits above the panels, with no cover or cover placeholder
    And every panel sits side by side in one row, in reading order, each with its captions and dialogue

  @REQ-585-2
  Scenario: A quick strip wraps on a phone
    Given I made a quick strip from the article "https://example.com/article"
    When I open the viewer on a 320 px wide phone
    Then the panels wrap onto more rows, in reading order, and the page doesn't scroll sideways

  @REQ-585-3
  Scenario: The downloaded quick strip reads the same
    Given I made a quick strip from the article "https://example.com/article"
    When I download it and open the file with no network
    Then the title sits above the panels, and every panel sits side by side in one row on a wide screen

  @REQ-585-4
  Scenario: A printed quick strip keeps its row
    Given I made a quick strip from the article "https://example.com/article"
    When I print the viewer
    Then the title and every panel, side by side in one row, fit on the first page

  @REQ-585-5
  Scenario: A comic that isn't a quick strip still reads one panel after another
    Given I made a comic from the article "https://example.com/article"
    When I open the viewer, and when I download it
    Then its cover comes first and its panels follow one after another, as before
