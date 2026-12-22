Feature: A Panels comic reads one panel after another

  # A Pages comic with panels 1 and 2 side by side on page 1, then switched to Panels: its pages
  # are kept, but it reads one panel per page, each in a phone's shape (#897).
  @REQ-897-1
  Scenario: The reader shows a Panels comic one panel after another on a landscape screen
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1 and 2 on page 1 as "2 side by side"
    And I switched it to Panels
    When I read the comic on a landscape screen
    Then each panel is a page of its own, one under the other, in a phone's shape

  @REQ-897-2
  Scenario: The downloaded file shows a Panels comic one panel after another
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1 and 2 on page 1 as "2 side by side"
    And I switched it to Panels
    When I download the comic and open the file on a landscape screen
    Then each panel is a page of its own, one under the other, in a phone's shape

  @REQ-897-3
  Scenario: Printing a Panels comic puts one panel on each page
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1, 2 and 3 on page 1 as "1 big and 2 small"
    And I switched it to Panels
    When I open it in the printed viewer
    Then each printed page after the cover holds one panel, in reading order

  @REQ-897-4
  Scenario: A Panels comic reads only the panels in the comic
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, not in comic"
    And I switched it to Panels
    When I read the comic on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page
