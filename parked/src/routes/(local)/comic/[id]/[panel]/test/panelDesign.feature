Feature: The panel page's layout

  @REQ-323-4
  Scenario Outline: Character references are toggle buttons
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 3
    Then <check>

    Examples:
      | check                                                                                                                       |
      | the character who speaks in panels 1, 2 and 3 has two 44 by 44 px reference toggles in a row that scrolls sideways          |
      | pressing one of that character's toggles releases the other, pressing it again releases it, and "1 selected" shows while one is pressed |
      | adding the image with one of that character's toggles pressed sends only that reference                                    |
