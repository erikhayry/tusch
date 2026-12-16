Feature: The breadcrumb on the comic views

  @REQ-311-1
  Scenario Outline: The nested comic views show a breadcrumb in the header
    Given I made a comic from the article "https://example.com/article"
    When I open <view> on a <width> px wide screen
    Then <check>

    Examples:
      | view                    | width | check                                                                                          |
      | the comic page          | 1280  | the breadcrumb reads "Comics", a link to my library, then the comic's title as the current page |
      | its second panel's page | 1280  | the breadcrumb reads "Comics" and the comic's title as links, then "Panel 2" as the current page |
      | its second panel's page | 1280  | the breadcrumb's title link opens the comic page from the keyboard                             |
      | the comic page          | 320   | the breadcrumb sits under the wordmark row, and the page does not scroll sideways              |

  @REQ-311-2
  Scenario Outline: A breadcrumb title is one line, and an empty title is named
    Given I made a comic titled "<title>"
    When I open its second panel's page on a 1280 px wide screen
    Then <check>

    Examples:
      | title                                                                                                                                                      | check                                                                                    |
      | A very long comic title that keeps going that keeps going that keeps going that keeps going that keeps going that keeps going that keeps going that keeps going | the breadcrumb's title link takes one line and is named with the whole title, and the page does not scroll sideways |
      |                                                                                                                                                            | the breadcrumb's title link reads "Untitled comic"                                       |

  @REQ-311-3
  Scenario Outline: Other views have no breadcrumb
    Given I made a comic from the article "https://example.com/article"
    When I go to <view>
    Then the page has a header but no breadcrumb

    Examples:
      | view                      |
      | my library                |
      | the create page           |
      | Settings                  |
      | its viewer                |
      | a comic that doesn't exist |

  @REQ-311-4
  Scenario: The panel page has no "Back to Comic" link
    Given I made a comic from the article "https://example.com/article"
    When I open its second panel's page on a 1280 px wide screen
    Then it has no "Back to Comic" link

  @REQ-342-1
  Scenario Outline: The breadcrumb nav is named in both languages
    Given I made a comic from the article "https://example.com/article"
    When I open the comic page in <language> on a 1280 px wide screen
    Then the breadcrumb is named "<name>", and no navigation is named "<other>"

    Examples:
      | language | name       | other      |
      | English  | Breadcrumb | Brödsmulor |
      | Swedish  | Brödsmulor | Breadcrumb |
