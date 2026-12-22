Feature: Pages in the reader and the downloaded comic

  # A comic of 3 panels: "the panels that were 1 and 3" are all it shows.
  @REQ-593-12
  Scenario: The reader shows only the panels on a page
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, not in comic"
    When I read the comic on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page

  @REQ-593-13
  Scenario: The downloaded file shows only the panels on a page
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, not in comic"
    When I download the comic and open the file on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page

  @REQ-496-5
  Scenario: The reader shows a page's panels side by side on a landscape screen
    Given I made a Pages comic from the article "https://example.com/article"
    And I created the first panel's image
    And I put panels 1 and 2 on page 1 as "2 side by side"
    When I read the comic on a landscape screen
    Then the first two panels are side by side on one page
    And the first panel's image fills its half of the page
    And its captions and speech bubbles are over the image

  @REQ-496-6
  Scenario: The reader shows one panel per screen on a phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I set page 1's layout to "4 in a grid"
    When I read the comic on a phone
    Then the first panel is as wide as the reader and nearly as tall as the screen
    And the top of the next panel shows below it

  @REQ-496-7
  Scenario: Printing the reader follows the page layouts
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I put panels 1, 2 and 3 on page 1 as "1 big and 2 small"
    When I open it in the printed viewer
    Then the second printed page holds panels 1, 2 and 3, with panel 1 the big one
    And the third printed page holds panel 4
