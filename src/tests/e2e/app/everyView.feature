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
      | setup                 | action                                                    | result                              |
      | the app runs          | I press Tab through each view                             | Tab reached every control, in order |
      | I saved my OpenAI key | I choose "gpt-6-luna" as the text model with the keyboard | the text model shows "gpt-6-luna"   |

  @REQ-038
  Scenario Outline: The focused control has a visible focus indicator
    When <action>
    Then <result>

    Examples:
      | action                        | result                                                     |
      | I press Tab through each view | every control showed a focus indicator when Tab reached it |

  @REQ-040
  Scenario: No view scrolls horizontally at 320 px
    When I open each view, with its dialog open, on a 320 px wide screen
    Then no view is wider than the screen

  @REQ-735-1
  Scenario: No view scrolls horizontally at 320 px in Swedish
    When I open each view in Swedish on a 320 px wide screen
    Then no view is wider than the screen

  @REQ-294-5
  Scenario: Fonts load from the app's own origin
    When I open each view
    Then no view asked another host for anything, and each fetched its fonts from the app
