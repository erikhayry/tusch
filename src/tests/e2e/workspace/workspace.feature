Feature: The comic's workspace

  @REQ-010 @slow
  Scenario Outline: The workspace shows the comic and its panels
    Given I made <comic> from the article "https://example.com/article"
    When I open its comic page
    Then it shows the comic's title, its cover if it has one, and every panel in the storyboard with its image if it has one
    And selecting a panel shows it on the stage, with its captions and dialogue in the inspector

    Examples:
      | comic                        |
      | a comic without panel images |
      | a one-panel comic            |
      | a complete comic             |

  @REQ-236-3
  Scenario: A comic with an empty title shows "Untitled comic"
    Given I made a comic from the article "https://example.com/article/mock-error:empty-title"
    When I open its comic page
    Then its level-1 heading is "Untitled comic" and the document title "Untitled comic · Tusch"
    And the page has no empty heading

  @REQ-298-2
  Scenario Outline: The stage moves to the previous and next panel
    Given I made a comic from the article "https://example.com/article"
    When I open its <which> panel on a <width> px wide screen
    Then <check>

    Examples:
      | which  | width | check                                                                |
      | second | 1280  | "Next" opens panel 3, then "Previous" opens panel 2 and then panel 1 |
      | first  | 1280  | "Previous" is shown and marked disabled, and "Next" works            |
      | last   | 1280  | "Next" is shown and marked disabled, and "Previous" works            |
