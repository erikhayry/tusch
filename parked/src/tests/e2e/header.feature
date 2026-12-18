Feature: Header

  @REQ-294-6
  Scenario Outline: Text fields are at least 16 px on narrow screens
    When I open <page> on a 320 px wide screen
    Then every text field on it is at least 16 px

    Examples:
      | page            |
      | the create page |

  @REQ-468-2
  Scenario: The phone menu's links have the same icons
    When I open my library on a phone and open the menu
    Then the menu shows "Comics" and "Settings" as buttons, each with an icon a screen reader skips
