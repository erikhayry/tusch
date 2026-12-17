Feature: Checks over every view

  The rows that wait for later screens; the rest is in src/tests/e2e/app/everyView.feature
  (#628). docs/v2/requirements.md has their v2 words.

  @REQ-037
  Scenario Outline: Every control can be operated with the keyboard alone
    Given <setup>
    When <action>
    Then <result>

    Examples:
      | setup                                                         | action                                                                | result                                       |
      | I have no OpenAI key saved                                    | I type an article address and press Enter on "Create comic"           | the new comic's page opens                   |
      | I made a comic from the article "https://example.com/article" | I type "KEYBOARD CAPTION" as a new caption on panel 1 and press Enter | panel 1's last caption is "KEYBOARD CAPTION" |
      | I made a comic from the article "https://example.com/article" | I press Space on "Delete Panel 3" and confirm                         | the comic has one panel fewer                |
      | I saved my OpenAI key                                         | I choose "gpt-6-luna" as the text model with the keyboard             | the text model select shows "gpt-6-luna"     |

  @REQ-038
  Scenario Outline: The focused control has a visible focus indicator
    When <action>
    Then <result>

    Examples:
      | action                                                                          | result                                                                   |
      | I press Tab to the first control on the create page, in the light colour scheme | its indicator is the ring colour, with at least 3:1 contrast to the page |
      | I press Tab to the first control on the create page, in the dark colour scheme  | its indicator is the ring colour, with at least 3:1 contrast to the page |
