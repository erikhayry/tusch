Feature: Finding your way on the panel page

  @REQ-298-1
  Scenario Outline: The panel page shows the panel's position above its heading
    Given I made a comic from the article "https://example.com/article"
    And I added an untitled panel before panel 1
    When I open panel <number>
    Then it shows "Panel <number> of" the panel count above a heading that reads <heading>

    Examples:
      | number | heading     |
      | 1      | "Panel 1"   |
      | 2      | its title   |

  @REQ-298-2
  Scenario Outline: The panel page links to the previous and next panel
    Given I made a comic from the article "https://example.com/article"
    When I open its <which> panel on a <width> px wide screen
    Then <check>

    Examples:
      | which  | width | check                                                                                          |
      | second | 1280  | Next opens panel 3, then Prev opens panel 2 and then panel 1                                    |
      | second | 1280  | "Prev" and "Next" are chevron links at the two ends of the panel list, named for screen readers |
      | second | 320   | "Prev" and "Next" are links that read their name beside an arrow, pinned to the bottom while I scroll |
      | first  | 1280  | "Prev" is shown, marked disabled and not a link, and "Next" is a link                           |
      | last   | 1280  | "Next" is shown, marked disabled and not a link, and "Prev" is a link                           |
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
      | 1280  |
      | 320   |
