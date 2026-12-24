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

  @REQ-1029-1
  Scenario Outline: The reader shows a page in its layout on a phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels <panels> on page 1 as "<layout>"
    When I read the comic on a phone
    Then page 1 shows its panels as "<layout>", as wide as the reader and no taller than the screen
    And every caption and speech bubble on it is whole, inside its own panel

    Examples:
      | layout            | panels        |
      | 2 stacked         | 1 and 2       |
      | 2 side by side    | 1 and 2       |
      | 1 big and 2 small | 1, 2 and 3    |
      | 4 in a grid       | 1, 2, 3 and 4 |

  @REQ-1029-2
  Scenario: A page's panels show their portrait images on a phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I created the first panel's image
    And I put panels 1 and 2 on page 1 as "2 side by side"
    When I read the comic on a phone
    Then the first two panels are side by side on one page
    And panel 1 shows its portrait image
    And the first panel's image fills its half of the page

  @REQ-1029-3
  Scenario: A panel with much text makes its page taller instead of cutting the text off
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1 and 2 on page 1 as "2 side by side"
    And panel 1's first caption is 400 characters long
    When I read the comic on a phone
    Then every caption and speech bubble on it is whole, inside its own panel

  @REQ-496-7
  Scenario: Printing the reader follows the page layouts
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I put panels 1, 2 and 3 on page 1 as "1 big and 2 small"
    When I open it in the printed viewer
    Then the second printed page holds panels 1, 2 and 3, with panel 1 the big one
    And the third printed page holds panel 4
