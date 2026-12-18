Feature: Installed app

  @REQ-93-1
  Scenario Outline: The app has a web app manifest and icons
    When I look at <page>
    Then it links a web app manifest and a theme colour
    And the manifest names the app "Tusch", opens standalone at "/", and its 192 px, 512 px, maskable and SVG icons are images

    Examples:
      | page           |
      | a comic's page |

  @REQ-93-3
  Scenario Outline: The service worker leaves other requests to the network
    Given I made a comic with images and visited its first panel with the service worker
    When <request>
    Then <answer>

    Examples:
      | request                                                                                         | answer                                                    |
      | the network answers Settings with a page "mocked settings" and I go to Settings                  | I see "mocked settings"                                   |
