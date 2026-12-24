Feature: Pages in the downloaded comic

  @REQ-525-1
  Scenario: The downloaded file shows a page's panels side by side on a landscape screen
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1 and 2 on page 1 as "2 side by side"
    When I download the comic and open the file on a landscape screen
    Then the first two panels are side by side on one page

  @REQ-1029-4
  Scenario: The downloaded file shows a page in its layout on a phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1, 2, 3 and 4 on page 1 as "4 in a grid"
    When I download the comic and open the file on a phone
    Then page 1 shows its panels as "4 in a grid", as wide as the reader and no taller than the screen
    And every caption and speech bubble on it is whole, inside its own panel

  @REQ-525-3
  Scenario: Printing the downloaded file follows the page layouts
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I put panels 1, 2 and 3 on page 1 as "1 big and 2 small"
    When I open it in the printed downloaded file
    Then the second printed page holds panels 1, 2 and 3, with panel 1 the big one
