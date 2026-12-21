Feature: The header

  @REQ-783-1
  Scenario: The Tusch wordmark has the text colour
    When I open my library with a light and then a dark colour scheme on my system
    Then the "Tusch" wordmark is black, then white, the same colour as the text

  @REQ-468-1
  Scenario: The side panel shows its actions with icons
    When I open my library on a wide screen
    Then the side panel shows "Import a comic file" and "Settings", each with an icon a screen reader skips

  @REQ-539-2
  Scenario: Nothing scrolls under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library and scroll down
    Then the bar with "Tusch" stays at the top, its colour fills the screen behind the notch
    And no page text shows above it

  @REQ-294-6
  Scenario Outline: Text fields are at least 16 px on narrow screens
    When I open <page> on a 320 px wide screen
    Then every text field on it is at least 16 px

    Examples:
      | page     |
      | Settings |

  @REQ-468-3
  Scenario: Everything that looks like a button shows a pointer
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a wide screen
    Then every button, button-styled link and button-like trigger on it shows a pointer cursor
