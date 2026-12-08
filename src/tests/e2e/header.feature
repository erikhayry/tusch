Feature: Header

  @REQ-468-1
  Scenario: The wide header shows its links as buttons with icons
    When I open my library on a wide screen
    Then the header shows "Comics" and "Settings" as buttons, each with an icon a screen reader skips
    And "Comics" is marked as the current page and looks different from "Settings"

  @REQ-468-2
  Scenario: The phone menu's links have the same icons
    When I open my library on a phone and open the menu
    Then the menu shows "Comics" and "Settings" as buttons, each with an icon a screen reader skips

  @REQ-468-3
  Scenario: Everything that looks like a button shows a pointer
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a wide screen
    Then every button, button-styled link and button-like trigger on it shows a pointer cursor

  @REQ-468-4
  Scenario: A disabled button keeps the default cursor
    When I open Settings without an API key saved
    Then the disabled "Save models" button shows the default cursor
