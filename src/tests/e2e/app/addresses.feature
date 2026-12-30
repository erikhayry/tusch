Feature: Addresses

  @REQ-023
  Scenario Outline: Every local comic and panel is directly addressable
    Given I made a comic from the article "https://example.com/article"
    When I open <address> by its address, then reload it
    Then it shows <heading> as its heading

    Examples:
      | address         | heading           |
      | its comic page  | the comic's title |
      | its first panel | "Panel 1"         |

  @REQ-024
  Scenario Outline: Missing comics and panels show not found
    Given I made two comics from the article "https://example.com/article"
    When I open <address>
    Then a 404 page says "<message>"

    Examples:
      | address                                        | message         |
      | a comic that doesn't exist                     | Comic not found |
      | the viewer of a comic that doesn't exist       | Comic not found |
      | a panel that doesn't exist in my comic         | Panel not found |
      | my first comic with a panel of my second comic | Panel not found |

  @REQ-1081-1
  Scenario Outline: What is missing is named, with a way back
    Given I made a comic from the article "https://example.com/article"
    When I open <address>
    Then a 404 page says "<message>", with a link "<back>"

    Examples:
      | address                                     | message                                 | back                 |
      | a page my comic doesn't have                | The comic has no page with that number. | Back to the comic    |
      | a character my comic doesn't have           | This character isn't in the comic.      | Back to the comic    |
      | an address Tusch doesn't have               | Tusch has no page at this address.      | Back to your library |
      | a new episode of a comic that doesn't exist | This comic isn't in your library.       | Back to your library |

  @REQ-1081-2
  Scenario: A screen that can't load says so
    Given I made a comic from the article "https://example.com/article"
    When I open the Reader and its part of the app can't be fetched
    Then I see "This part of Tusch couldn't load. Reload the page to try again."
