Feature: Header

  @REQ-468-4
  Scenario: A disabled button keeps the default cursor
    When I open Settings without an API key saved
    Then the disabled "Save models" button shows the default cursor

  @REQ-539-3
  Scenario: The panel bar sticks below the header on a phone
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel on a phone and scroll down
    Then "Prev" and "Next" stay just below the header, not hidden behind it

  @REQ-539-4
  Scenario: The header never hides what I tab to
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a phone, scroll to the bottom and tab back up through it
    Then every control I reach is fully visible below the header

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
