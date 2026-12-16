Feature: Comics live in the browser, at their own addresses

  @REQ-022
  Scenario: Changes persist locally across reloads
    Given I made a comic from the article "https://example.com/article"
    When I rename it to "Kept title" and add the caption "KEPT CAPTION" to panel 1
    And I reload the page
    Then the comic is titled "Kept title" and panel 1 shows "KEPT CAPTION", read from my browser's storage

  @REQ-023
  Scenario Outline: Every local comic and panel is directly addressable
    Given I made a comic from the article "https://example.com/article"
    When I open <address> by its address, then reload it
    Then it shows <heading> as its heading

    Examples:
      | address          | heading        |
      | its comic page   | the comic's title |
      | its first panel  | "Panel 1"      |

  @REQ-024
  Scenario Outline: Missing comics and panels show not found
    Given I made two comics from the article "https://example.com/article"
    When I open <address>
    Then a 404 page says "<message>"

    Examples:
      | address                                          | message         |
      | a comic that doesn't exist                       | Comic not found |
      | the viewer of a comic that doesn't exist         | Comic not found |
      | a panel that doesn't exist in my comic           | Panel not found |
      | my first comic with a panel of my second comic   | Panel not found |

  @REQ-027
  Scenario Outline: The raw view shows the comic data
    When <making>
    And I open its raw view
    Then it shows the comic's id, title and story as JSON, <source>

    Examples:
      | making                                                                  | source             |
      | I make a comic from a story                                             | and no source      |
      | I make a comic from the article "https://example.com/article" and a story | and its source     |
