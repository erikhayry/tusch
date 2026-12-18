Feature: The Reader's bar and end card

  @REQ-299-1
  Scenario Outline: The Reader has its own bar
    Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
    When I read the comic on <screen>
    Then <check>

    Examples:
      | screen             | check                                                                                                         |
      | a landscape screen | its only banner holds "Back to editing", "Download" and "Library", with no wordmark and no global navigation |
      | a landscape screen | the bar fades as I scroll down, and comes back when I scroll up                                              |
      | a landscape screen | the bar comes back when I Tab to it, and doesn't fade while it holds focus                                   |
      | a phone            | "Back to editing", "Download" and "Library" are at least 36 px, with those names, and Tab reaches them        |

  @REQ-299-2
  Scenario Outline: The Reader ends with an end card
    Given I made <comic> from the article "https://example.com/article"
    When I read it to the end
    Then after the last panel it shows "The end", <count>, and "Back to editing", "Download" and "Library"
    And "Library" opens my library, and "Back to editing" opens its workspace

    Examples:
      | comic                                                 | count           |
      | a comic with a cover and an image for its first panel | the panel count |
      | a one-panel comic                                     | "1 panel"       |
