Feature: The header

  @REQ-294-1
  Scenario: Every view but the viewer has a header with the Tusch wordmark
    When I open each view but the viewer
    Then each has one header, outside its main content, whose "Tusch" link takes me to my library

  @REQ-783-1
  Scenario: The Tusch wordmark has the text colour
    When I open my library with a light and then a dark colour scheme on my system
    Then the "Tusch" wordmark is black, then white, the same colour as the text

  @REQ-294-2
  Scenario Outline: The header has main navigation
    When I open <page> on a 1024 px wide screen
    Then the header's navigation links "Library" and "Settings", marking "<current>" as the current page

    Examples:
      | page       | current  |
      | my library | Library  |
      | Settings   | Settings |

  @REQ-468-1
  Scenario: The header shows its links with icons
    When I open my library on a wide screen
    Then the header shows "Library" and "Settings" as links, each with an icon a screen reader skips
    And "Library" is marked as the current page and looks different from "Settings"

  @REQ-539-2
  Scenario: Nothing scrolls under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library and scroll down
    Then the header's colour fills the screen above it, behind the notch
    And no page text shows above the header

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
