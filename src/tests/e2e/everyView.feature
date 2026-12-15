Feature: Checks over every view

  Each check opens every view in views.ts, as a user gets there, so a new view is checked too.

  @REQ-035
  Scenario Outline: Every view passes an axe scan
    When I scan each view, with its dialog open, in the <scheme> colour scheme
    Then no view has an accessibility violation

    Examples:
      | scheme |
      | light  |
      | dark   |

  @REQ-037
  Scenario Outline: Every control can be operated with the keyboard alone
    Given <setup>
    When <action>
    Then <result>

    Examples:
      | setup                                                         | action                                                             | result                                       |
      | I have no OpenAI key saved                                    | I type an article address and press Enter on "Create comic"        | the new comic's page opens                   |
      | I made a comic from the article "https://example.com/article" | I type "KEYBOARD CAPTION" as a new caption on panel 1 and press Enter | panel 1's last caption is "KEYBOARD CAPTION" |
      | I made a comic from the article "https://example.com/article" | I press Space on "Delete Panel 3" and confirm                      | the comic has one panel fewer                |
      | I saved my OpenAI key                                         | I choose "gpt-6-luna" as the text model with the keyboard          | the text model select shows "gpt-6-luna"     |
      | I made a comic from the article "https://example.com/article" | I press Tab through each view                                      | Tab reached every control, in order          |

  @REQ-038
  Scenario Outline: The focused control has a visible focus indicator
    When <action>
    Then <result>

    Examples:
      | action                                                             | result                                                                    |
      | I press Tab through each view                                      | every control showed a focus indicator when Tab reached it                |
      | I press Tab to the first control on the create page, in the light colour scheme | its indicator is the ring colour, with at least 3:1 contrast to the page |
      | I press Tab to the first control on the create page, in the dark colour scheme  | its indicator is the ring colour, with at least 3:1 contrast to the page |

  @REQ-040
  Scenario: No view scrolls horizontally at 320 px
    When I open each view, with its dialog open, on a 320 px wide screen
    Then no view is wider than the screen

  @REQ-033
  Scenario Outline: Routes accept only the actions their forms use
    When a form posts each action to <page>
    Then it handles <handled> and refuses <refused>

    Examples:
      | page              | handled                                                         | refused                                                           |
      | my library        | "client", "byok" and "config"                                   | "create-comic"                                                    |
      | the create page   | "create-comic", "create-panel-image" and "generate-style"       | "client" and "create-panel"                                       |
      | a comic's page    | "create-cover-image", "fix-character-crop", "create-panel" and "client" | "create-panel-image" and "config"                         |
      | a panel's page    | "create-panel", "create-panel-image" and "client"               | "create-comic", "create-cover-image" and "fix-character-crop"     |
      | a comic's viewer  | nothing                                                         | "client", "create-panel", "create-cover-image" and "fix-character-crop" |
      | Settings          | "byok" and "config"                                             | "client", "create-comic" and "fix-character-crop"                 |
