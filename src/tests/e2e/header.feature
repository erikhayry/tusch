Feature: The header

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
