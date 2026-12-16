Feature: Pages in the downloaded comic

  @REQ-525-1
  Scenario: The downloaded file shows a page's panels side by side on a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I put panels 1 and 2 on page 1 as "2 side by side"
    When I download the comic and open the file on a landscape screen
    Then the first two panels are side by side on one page

  @REQ-525-2
  Scenario: The downloaded file shows one panel per screen on a phone
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "4 in a grid" and saved the pages
    When I download the comic and open the file on a phone
    Then the first panel is as wide as the reader and nearly as tall as the screen

  @REQ-525-3
  Scenario: Printing the downloaded file follows the page layouts
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I put panels 1, 2 and 3 on page 1 as "1 big and 2 small"
    When I open it in the printed downloaded file
    Then the second printed page holds panels 1, 2 and 3, with panel 1 the big one

  # A comic of 3 panels: "the panels that were 1 and 3" are all it shows.
  @REQ-593-13
  Scenario: The downloaded file shows only the panels on a page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, on the side"
    When I download the comic and open the file on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page
