Feature: The header

  @REQ-294-1
  Scenario: My library has a side panel instead of the header
    When I open each view but the viewer
    Then my library has a side panel with the "Tusch" wordmark, "Import a comic file" and "Settings", and no header
    And every other view has one header, outside its main content, whose "Tusch" link takes me to my library

  @REQ-783-1
  Scenario: The Tusch wordmark has the text colour
    When I open my library with a light and then a dark colour scheme on my system
    Then the "Tusch" wordmark is black, then white, the same colour as the text

  @REQ-294-2
  Scenario: The header links to my library and Settings
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1024 px wide screen
    Then the header's navigation links "Library" and "Settings", marking neither as the current page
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

  @REQ-539-1
  Scenario: The header stays at the top while I scroll
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a phone and on a wide screen and scroll to the bottom
    Then the header with "Tusch" is still at the top of the screen

  @REQ-539-3
  Scenario: The workspace tabs stick below the header on a phone
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel on a phone and scroll down
    Then the "Pages", "Panel" and "Cast" tabs stay just below the header, not hidden behind it

  @REQ-539-4
  Scenario: The header never hides what I tab to
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a phone, scroll to the bottom and tab back up through it
    Then every control I reach is fully visible below the header
