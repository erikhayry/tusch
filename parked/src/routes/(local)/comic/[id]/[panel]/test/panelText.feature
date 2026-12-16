Feature: Editing a panel's captions and dialogue

  @REQ-019
  Scenario Outline: Captions can be added, changed and removed
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and <action>
    Then panel 2 has the captions it had, <change>, also after a reload

    Examples:
      | action                                     | change                                                     |
      | add the caption "A NEW CAPTION"            | with "A NEW CAPTION" added at the end, and the new caption field is empty |
      | change its first caption to "NEW CAPTION"  | with the first one now "NEW CAPTION"                       |
      | remove its first caption                   | without the first one                                      |

  @REQ-020
  Scenario Outline: Dialogue lines can be changed and removed
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and <action>
    Then panel 2 has the lines it had, <change>, also after a reload

    Examples:
      | action                                  | change                                |
      | change its first line to "NEW DIALOGUE" | with the first one now "NEW DIALOGUE" |
      | remove its first line                   | without the first one                 |
