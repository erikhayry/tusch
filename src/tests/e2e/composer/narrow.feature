Feature: New comic on a narrow phone

  @REQ-962-1
  Scenario Outline: The form fits its column at 320 px
    When I open the "Create New Comic" page on a 320 px wide screen
    And I choose "<kind>"
    Then the fields have the same margin on the left and the right, and nothing in the form reaches past the screen

    Examples:
      | kind              |
      | Full comic        |
      | Quick strip       |
      | Write it yourself |
      | Kids comic        |

  @REQ-962-2
  Scenario: The form fits its column while a failure shows at 320 px
    When making a comic from a story fails with an upstream error
    And I open "Show details" on a 320 px wide screen
    Then the fields have the same margin on the left and the right, and nothing in the form reaches past the screen
