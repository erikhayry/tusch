Feature: Finding your way on the panel page

  @REQ-298-2
  Scenario Outline: The panel page links to the previous and next panel
    Given I made a comic from the article "https://example.com/article"
    When I open its <which> panel on a <width> px wide screen
    Then <check>

    Examples:
      | which  | width | check                                                                                          |
      | second | 320   | "Prev" and "Next" are links that read their name beside an arrow, pinned to the bottom while I scroll |
      | first  | 320   | "Prev" is shown, marked disabled and not a link, pinned to the bottom, and "Next" is a link     |
      | last   | 320   | "Next" is shown, marked disabled and not a link, pinned to the bottom, and "Prev" is a link     |

  @REQ-298-3
  Scenario Outline: The panel page links to the reader
    Given I made a comic from the article "https://example.com/article"
    When I open its second panel on a <width> px wide screen
    And I follow "Read comic"
    Then the comic's viewer opens

    Examples:
      | width |
      | 320   |
