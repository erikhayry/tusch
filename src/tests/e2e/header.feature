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

  @REQ-539-1
  Scenario: The header stays at the top while I scroll
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a phone and on a wide screen and scroll to the bottom
    Then the header with "Tusch" is still at the top of the screen

  @REQ-539-2
  Scenario: Nothing scrolls under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library and scroll down
    Then the header's colour fills the screen above it, behind the notch
    And no page text shows above the header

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

  @REQ-294-1
  Scenario: Every view but the viewer has a header with the Tusch wordmark
    When I open each view but the viewer
    Then each has one header, outside its main content, whose "Tusch" link takes me to my library

  @REQ-294-2
  Scenario Outline: The header has main navigation on wide screens
    When I open <page> on a 1024 px wide screen
    Then the header's navigation links "Comics" and "Settings", marking "<current>" as the current page<also>

    Examples:
      | page       | current  | also                                                          |
      | my library | Comics   | , and its "Create New Comic" link opens the create page |
      | Settings   | Settings |                                                               |

  @REQ-294-3
  Scenario Outline: The header switches language at every width
    When I open Settings on a <width> px wide screen
    Then the language menu shows "EN", with "English" chosen
    When I choose "SV" from the language menu in the header
    Then Settings is in Swedish and the language menu shows "SV"
    When I choose "EN" from the language menu in the header
    Then Settings is in English and the language menu shows "EN"

    Examples:
      | width |
      | 1024  |
      | 320   |

  @REQ-294-5
  Scenario: Fonts load from the app's own origin
    When I open each view
    Then no view asked another host for anything, and each fetched its fonts from the app

  @REQ-294-6
  Scenario Outline: Text fields are at least 16 px on narrow screens
    When I open <page> on a 320 px wide screen
    Then every text field on it is at least 16 px

    Examples:
      | page            |
      | the create page |
      | Settings        |
