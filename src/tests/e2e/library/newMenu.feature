Feature: The Library's New menu

  Beside "New comic", the Library's header has a menu with the other ways to start: a quick
  strip, a comic I write myself, a kids comic, and importing a comic file (docs/v2/ux-proposal.md, "Library
  and series").

  @REQ-726-1
  Scenario Outline: The New menu opens the create page on <item>
    Given I go to my library
    When I pick "<item>" from my library's New menu
    Then the create page opens with its "<item>" tab chosen

    Examples:
      | item              |
      | Quick strip       |
      | Write it yourself |
      | Kids comic        |

  @REQ-726-2
  Scenario: A comic file dropped on my library is imported
    Given I made a comic from the article "https://example.com/article" and exported its data
    And I open my library in another browser
    When I drop that file on my library
    Then its comic page opens with the same title, cover, panels and characters, images included
