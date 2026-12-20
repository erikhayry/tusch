Feature: Ways to start a comic

  Above the comics, the Library offers each way to start as a card: a full comic, a quick
  strip, a comic I write myself and a kids comic. Its side panel imports a comic file (#787).

  @REQ-726-1
  Scenario Outline: A way to start opens the create page on <item>
    Given I go to my library
    When I choose "<item>" from the ways to start
    Then the create page opens with its "<item>" tab chosen

    Examples:
      | item              |
      | Full comic        |
      | Quick strip       |
      | Write it yourself |
      | Kids comic        |

  @REQ-726-2
  Scenario: A comic file dropped on my library is imported
    Given I made a comic from the article "https://example.com/article" and exported its data
    And I open my library in another browser
    When I drop that file on my library
    Then its comic page opens with the same title, cover, panels and characters, images included
